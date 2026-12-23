package dev.glassmusic.app.data

import java.io.ByteArrayOutputStream
import java.io.Closeable
import java.io.InputStream
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URI
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/*
 * A very small WebSocket client: just enough for the loopback build feed.
 *
 * The app has no HTTP library beyond HttpURLConnection, and java.net.http does
 * not exist on Android, so this speaks RFC 6455 directly: one text frame out,
 * text/binary frames in, ping answered, fragments reassembled. It is not a
 * general-purpose client — no TLS, no extensions, no subprotocols — because the
 * feed it talks to is plain ws on loopback.
 */

internal const val WS_CONTINUATION = 0x0
internal const val WS_TEXT = 0x1
internal const val WS_BINARY = 0x2
internal const val WS_CLOSE = 0x8
internal const val WS_PING = 0x9
internal const val WS_PONG = 0xA

private const val WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

internal class Frame(val opcode: Int, val payload: ByteArray, val fin: Boolean)

/** One complete message, with the payload kept as text or as bytes. */
class FeedMessage(val text: String?, val binary: ByteArray?)

/**
 * Encode one frame. Client frames must be masked; the payload is XORed with a
 * fresh 4-byte key as RFC 6455 requires.
 */
internal fun encodeFrame(opcode: Int, payload: ByteArray, mask: Boolean): ByteArray {
    val out = ByteArrayOutputStream(payload.size + 14)
    out.write(0x80 or (opcode and 0x0F)) // FIN + opcode
    val length = payload.size
    val maskBit = if (mask) 0x80 else 0
    when {
        length < 126 -> out.write(maskBit or length)
        length <= 0xFFFF -> {
            out.write(maskBit or 126)
            out.write((length ushr 8) and 0xFF)
            out.write(length and 0xFF)
        }
        else -> {
            out.write(maskBit or 127)
            for (shift in 56 downTo 0 step 8) out.write(((length.toLong() ushr shift) and 0xFF).toInt())
        }
    }
    if (mask) {
        val key = ByteArray(4).also { SecureRandom().nextBytes(it) }
        out.write(key)
        for (index in payload.indices) {
            out.write((payload[index].toInt() xor key[index % 4].toInt()).toByte().toInt())
        }
    } else {
        out.write(payload)
    }
    return out.toByteArray()
}

/** Read one frame, unmasking it when the sender masked it. */
internal fun readFrame(input: InputStream): Frame {
    val first = input.read()
    val second = input.read()
    if (first < 0 || second < 0) error("the build feed closed the connection")
    val fin = first and 0x80 != 0
    val opcode = first and 0x0F
    val masked = second and 0x80 != 0
    var length = (second and 0x7F).toLong()
    if (length == 126L) {
        length = ((readByte(input) shl 8) or readByte(input)).toLong()
    } else if (length == 127L) {
        length = 0
        repeat(8) { length = (length shl 8) or readByte(input).toLong() }
    }
    if (length < 0 || length > 64L * 1024 * 1024) error("the build feed sent an unreasonable frame")
    val key = if (masked) ByteArray(4).also { readFully(input, it) } else null
    val payload = ByteArray(length.toInt()).also { readFully(input, it) }
    if (key != null) {
        for (index in payload.indices) {
            payload[index] = (payload[index].toInt() xor key[index % 4].toInt()).toByte()
        }
    }
    return Frame(opcode, payload, fin)
}

private fun readByte(input: InputStream): Int {
    val value = input.read()
    if (value < 0) error("the build feed closed the connection")
    return value
}

private fun readFully(input: InputStream, into: ByteArray) {
    var read = 0
    while (read < into.size) {
        val got = input.read(into, read, into.size - read)
        if (got < 0) error("the build feed closed the connection")
        read += got
    }
}

/** A connected feed. Close it when done; it owns its socket. */
class FeedSocket internal constructor(
    private val socket: Socket,
    private val input: InputStream,
    private val output: OutputStream,
) : Closeable {
    private val writeLock = Any()

    fun sendText(text: String) = write(encodeFrame(WS_TEXT, text.toByteArray(), true))

    private fun write(bytes: ByteArray) = synchronized(writeLock) {
        output.write(bytes)
        output.flush()
    }

    /**
     * The next text/binary message. Pings are answered here, so callers never
     * see control frames.
     */
    fun next(): FeedMessage {
        while (true) {
            val first = readFrame(input)
            when (first.opcode) {
                WS_PING -> {
                    write(encodeFrame(WS_PONG, first.payload, true))
                    continue
                }
                WS_PONG, WS_CONTINUATION -> continue
                WS_CLOSE -> error("the build feed closed the connection")
                else -> {
                    val buffer = ByteArrayOutputStream()
                    buffer.write(first.payload)
                    var frame = first
                    while (!frame.fin) {
                        frame = readFrame(input)
                        when (frame.opcode) {
                            WS_PING -> {
                                write(encodeFrame(WS_PONG, frame.payload, true))
                                continue
                            }
                            WS_PONG -> continue
                            WS_CLOSE -> error("the build feed closed the connection")
                            else -> buffer.write(frame.payload)
                        }
                    }
                    val bytes = buffer.toByteArray()
                    return if (first.opcode == WS_BINARY) {
                        FeedMessage(null, bytes)
                    } else {
                        FeedMessage(bytes.toString(Charsets.UTF_8), null)
                    }
                }
            }
        }
    }

    override fun close() {
        runCatching { socket.close() }
    }
}

/**
 * Open [url] (`ws://host:port/`) and complete the opening handshake.
 *
 * The host goes through [CleartextPolicy] first: ws is cleartext, so the feed
 * can only ever be a loopback or private-network address.
 */
suspend fun openFeedSocket(url: String, timeoutMs: Int = 4_000): FeedSocket =
    withContext(Dispatchers.IO) {
        val uri = URI(url)
        check(uri.scheme == "ws") { "the build feed only speaks ws://" }
        val host = uri.host ?: error("the build feed URL has no host")
        val port = if (uri.port > 0) uri.port else 80
        CleartextPolicy.requireAllowed("http://$host:$port")

        val socket = Socket()
        var connected = false
        try {
            socket.connect(InetSocketAddress(host.trim('[', ']'), port), timeoutMs)
            socket.soTimeout = timeoutMs * 5
            val key = Base64.getEncoder().encodeToString(ByteArray(16).also { SecureRandom().nextBytes(it) })
            val path = uri.rawPath?.takeIf { it.isNotEmpty() } ?: "/"
            val hostHeader = if (port == 80) host else "$host:$port"
            val request = buildString {
                append("GET $path HTTP/1.1\r\n")
                append("Host: $hostHeader\r\n")
                append("Upgrade: websocket\r\n")
                append("Connection: Upgrade\r\n")
                append("Sec-WebSocket-Key: $key\r\n")
                append("Sec-WebSocket-Version: 13\r\n")
                append("\r\n")
            }
            val output = socket.getOutputStream()
            output.write(request.toByteArray(Charsets.ISO_8859_1))
            output.flush()
            val input = socket.getInputStream()
            val head = readHandshake(input)
            val status = head.lineSequence().firstOrNull().orEmpty()
            check(status.contains(" 101")) { "the build feed refused the upgrade: $status" }
            val expected = Base64.getEncoder().encodeToString(
                MessageDigest.getInstance("SHA-1")
                    .digest((key + WS_GUID).toByteArray(Charsets.ISO_8859_1)),
            )
            val accept = head.lineSequence()
                .map { it.trim() }
                .firstOrNull { it.lowercase().startsWith("sec-websocket-accept:") }
                ?.substringAfter(':')
                ?.trim()
            check(accept == expected) { "the build feed answered with the wrong handshake key" }
            connected = true
            FeedSocket(socket, input, output)
        } finally {
            if (!connected) runCatching { socket.close() }
        }
    }

private fun readHandshake(input: InputStream): String {
    val buffer = ByteArrayOutputStream(512)
    while (buffer.size() < 8_192) {
        val byte = input.read()
        if (byte < 0) error("the build feed closed the connection during the handshake")
        buffer.write(byte)
        val text = buffer.toByteArray().toString(Charsets.ISO_8859_1)
        if (text.endsWith("\r\n\r\n")) return text
    }
    error("the build feed sent an oversized handshake")
}
