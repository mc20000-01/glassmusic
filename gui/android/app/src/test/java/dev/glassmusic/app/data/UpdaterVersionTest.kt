package dev.glassmusic.app.data

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UpdaterVersionTest {
    @Test
    fun `a higher patch, minor or major is an update`() {
        assertTrue(isNewerVersion("4.3.5", "4.3.4"))
        assertTrue(isNewerVersion("4.4.0", "4.3.9"))
        assertTrue(isNewerVersion("5.0.0", "4.99.99"))
    }

    @Test
    fun `the running build and older builds are not updates`() {
        assertFalse(isNewerVersion("4.3.4", "4.3.4"))
        assertFalse(isNewerVersion("4.3.3", "4.3.4"))
        assertFalse(isNewerVersion("3.9.9", "4.0.0"))
    }

    @Test
    fun `missing or unparsable versions never win`() {
        // The server sends null for artifacts whose name has no release number.
        assertFalse(isNewerVersion(null, "4.3.4"))
        assertFalse(isNewerVersion("", "4.3.4"))
        assertFalse(isNewerVersion("null", "4.3.4"))
        assertFalse(isNewerVersion("x86_64", "4.3.4"))
    }

    @Test
    fun `a suffix after the digits still parses`() {
        assertTrue(isNewerVersion("4.3.5-beta", "4.3.4"))
        assertFalse(isNewerVersion("4.3.4-beta", "4.3.4"))
    }

    @Test
    fun `numeric parts compare as numbers, not strings`() {
        assertTrue(isNewerVersion("4.10.0", "4.9.9"))
        assertTrue(isNewerVersion("4.3.10", "4.3.9"))
        assertFalse(isNewerVersion("4.3.9", "4.3.10"))
    }

    @Test
    fun `shorter versions pad with zeroes`() {
        assertTrue(isNewerVersion("4.4", "4.3.9"))
        assertFalse(isNewerVersion("4.3", "4.3.0"))
    }
}
