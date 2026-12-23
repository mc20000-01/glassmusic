package dev.glassmusic.app.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.Locale

/**
 * Updates over the loopback WebSocket feed (`src/build_feed.py`).
 *
 * Only used when the configured server is a loopback address: the feed binds
 * 127.0.0.1, so a phone pointed at a public server has no feed to talk to and
 * keeps using `/api/builds`. For a dev machine this is the faster path — one
 * connection lists the registry *and* streams the APK, with a checksum the
 * client verifies itself.
 */
object UpdateFeed {
    /** `GLASSMUSIC_BUILD_FEED_PORT`'s default in `src/build_feed.py`. */
    const val PORT = 8765

    /** `ws://…` for the feed, or null when the server is not on this machine. */
    fun url(server: String): String? {
        val uri = runCatching { java.net.URI(server) }.getOrNull() ?: return null
        val host = uri.host?.takeIf { it.isNotBlank() } ?: return null
        if (!isLoopback(host)) return null
        val literal = if (host.contains(':')) "[${host.trim('[', ']')}]" else host
        return "ws://$literal:$PORT"
    }

    /**
     * Loopback hosts the feed can be reached at, plus `10.0.2.2`, which is how
     * an Android emulator reaches the host machine's own 127.0.0.1.
     */
    internal fun isLoopback(host: String): Boolean {
        val plain = host.lowercase(Locale.ROOT).trim('[', ']')
        return plain == "localhost" || plain == "127.0.0.1" ||
            plain == "::1" || plain == "10.0.2.2"
    }

    /** The registry offer from `{"op":"list"}`, or null when up to date. */
    suspend fun list(feed: String): Result<AppUpdate?> = withContext(Dispatchers.IO) {
        runCatching {
            openFeedSocket(feed).use { socket ->
                socket.sendText("{\"op\":\"list\"}")
                val message = socket.next()
                val json = message.text ?: error("the build feed answered with binary data")
                parseBuilds(json, Updater.currentVersion, fromFeed = true)
            }
        }
    }

    /** Stream the Android APK over the feed and verify the bytes we were sent. */
    suspend fun download(
        context: Context,
        update: AppUpdate,
        onProgress: (Int) -> Unit,
    ): Result<File> = withContext(Dispatchers.IO) {
        runCatching {
            val feed = url(Prefs.server) ?: error("this server has no local build feed")
            openFeedSocket(feed).use { socket ->
                socket.sendText("{\"op\":\"file\",\"kind\":\"android\"}")
                val headerText = socket.next().text ?: error("the build feed sent no file header")
                val header = JSONObject(headerText)
                if (header.optString("type") != "file") {
                    error(header.optString("error").ifBlank { "the build feed refused the download" })
                }
                val total = header.optLong("bytes")
                if (total <= 0) error("the build feed sent no file size")
                val expected = header.optString("sha256").lowercase(Locale.ROOT)
                val file = File(
                    File(context.cacheDir, "updates").apply { mkdirs() },
                    "glassmusic-${update.version}.apk",
                )
                val digest = MessageDigest.getInstance("SHA-256")
                var written = 0L
                FileOutputStream(file).use { out ->
                    while (written < total) {
                        val message = socket.next()
                        val chunk = message.binary ?: break
                        out.write(chunk)
                        digest.update(chunk)
                        written += chunk.size
                        val percent = (written * 100 / total).toInt().coerceIn(0, 100)
                        withContext(Dispatchers.Main) { onProgress(percent) }
                    }
                }
                if (written != total) {
                    file.delete()
                    error("download was incomplete — try again")
                }
                val actual = digest.digest().joinToString("") { "%02x".format(it) }
                if (expected.isNotBlank() && actual != expected) {
                    file.delete()
                    error("download failed its checksum — try again")
                }
                file
            }
        }
    }
}
