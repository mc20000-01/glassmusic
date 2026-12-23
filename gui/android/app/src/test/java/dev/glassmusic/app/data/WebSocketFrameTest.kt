package dev.glassmusic.app.data

import java.io.ByteArrayInputStream
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/** Pure JVM tests: frames are encoded and decoded from byte arrays. */
class WebSocketFrameTest {
    private fun decode(bytes: ByteArray) = readFrame(ByteArrayInputStream(bytes))

    @Test
    fun `a masked client text frame round-trips`() {
        val payload = "{\"op\":\"list\"}".toByteArray()
        val frame = decode(encodeFrame(WS_TEXT, payload, mask = true))
        assertEquals(WS_TEXT, frame.opcode)
        assertTrue(frame.fin)
        assertArrayEquals(payload, frame.payload)
    }

    @Test
    fun `binary frames round-trip in both masking modes`() {
        val payload = ByteArray(64) { it.toByte() }
        for (mask in listOf(true, false)) {
            val frame = decode(encodeFrame(WS_BINARY, payload, mask))
            assertEquals(WS_BINARY, frame.opcode)
            assertArrayEquals(payload, frame.payload)
        }
    }

    @Test
    fun `both extended length forms are read back`() {
        for (size in listOf(1, 125, 126, 300, 65_535, 70_000)) {
            val payload = ByteArray(size) { (it % 251).toByte() }
            val frame = decode(encodeFrame(WS_BINARY, payload, mask = true))
            assertEquals("size $size", size, frame.payload.size)
            assertArrayEquals("size $size", payload, frame.payload)
        }
    }

    @Test
    fun `an unmasked server frame is accepted`() {
        val frame = decode(encodeFrame(WS_TEXT, "hi".toByteArray(), mask = false))
        assertEquals("hi", frame.payload.toString(Charsets.UTF_8))
    }

    @Test
    fun `a truncated frame fails instead of hanging`() {
        val full = encodeFrame(WS_BINARY, ByteArray(10), mask = false)
        try {
            decode(full.copyOf(full.size - 3))
            fail("a truncated frame was accepted")
        } catch (_: IllegalStateException) {
            // expected
        }
    }
}
