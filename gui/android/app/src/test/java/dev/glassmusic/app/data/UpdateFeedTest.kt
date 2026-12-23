package dev.glassmusic.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class UpdateFeedTest {
    @Test
    fun `a loopback server maps to the feed on its own host`() {
        assertEquals("ws://127.0.0.1:8765", UpdateFeed.url("http://127.0.0.1:8000"))
        assertEquals("ws://localhost:8765", UpdateFeed.url("http://localhost:8000"))
        assertEquals("ws://[::1]:8765", UpdateFeed.url("http://[::1]:8000"))
        // The emulator reaches the host machine's 127.0.0.1 as 10.0.2.2.
        assertEquals("ws://10.0.2.2:8765", UpdateFeed.url("http://10.0.2.2:8000"))
        assertEquals("ws://127.0.0.1:8765", UpdateFeed.url("https://127.0.0.1"))
    }

    @Test
    fun `remote and LAN servers have no feed`() {
        assertNull(UpdateFeed.url("https://glassmusic.example"))
        assertNull(UpdateFeed.url("http://192.168.1.5:8000"))
        assertNull(UpdateFeed.url("http://nas.local:8000"))
        assertNull(UpdateFeed.url(""))
    }

    @Test
    fun `only loopback addresses count`() {
        assertTrue(UpdateFeed.isLoopback("127.0.0.1"))
        assertTrue(UpdateFeed.isLoopback("[::1]"))
        assertFalse(UpdateFeed.isLoopback("192.168.1.5"))
        assertFalse(UpdateFeed.isLoopback("glassmusic.example"))
    }

    @Test
    fun `the newest android apk wins and is marked as coming from the feed`() {
        val update = parseBuilds(REGISTRY, current = "4.3.4", fromFeed = true)
        assertEquals("9.9.9", update?.version)
        assertTrue(update?.fromFeed == true)
        assertEquals("/apps/android/glassmusic-9.9.9.apk?v=abc", update?.path)
        assertEquals(42L, update?.bytes)
    }

    @Test
    fun `non-apk entries and older builds are ignored`() {
        val json = """{"builds":[
            {"kind":"macos","file":"glassmusic-macos-99.0.0.zip","version":"99.0.0","url":"/apps/macos/x.zip"},
            {"kind":"android","file":"glassmusic-4.3.4.apk","version":"4.3.4","url":"/apps/android/old.apk"},
            {"kind":"android","file":"glassmusic-4.2.0.apk","version":"4.2.0","url":"/apps/android/older.apk"}
        ]}"""
        assertNull(parseBuilds(json, current = "4.3.4", fromFeed = true))
    }

    @Test
    fun `a body without builds or with junk entries yields nothing`() {
        assertNull(parseBuilds("{}", current = "4.3.4", fromFeed = true))
        assertNull(parseBuilds("""{"builds":[{"kind":"android"}]}""", current = "4.3.4", fromFeed = true))
    }

    private companion object {
        const val REGISTRY = """{"type":"builds","generated":1,"builds":[
            {"kind":"linux-deb","file":"glassmusic_4.6.0_amd64.deb","version":"4.6.0","url":"/apps/linux/x.deb"},
            {"kind":"android","file":"glassmusic-9.9.9.apk","version":"9.9.9","url":"/apps/android/glassmusic-9.9.9.apk?v=abc","bytes":42,"note":"Android 14 and newer."}
        ]}"""
    }
}
