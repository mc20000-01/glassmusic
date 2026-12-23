package dev.glassmusic.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class YoutubeCookiesTest {
    @Test
    fun `a cookie header becomes Netscape rows without losing values containing equals`() {
        val entries = YoutubeCookies.collect(
            listOf(
                ".youtube.com" to "SAPISID=abc=def; VISITOR_INFO1_LIVE=xyz",
                ".google.com" to "__Secure-1PSID=session-value",
            ),
        )

        assertEquals(3, entries.size)
        assertEquals(listOf(".google.com", ".youtube.com", ".youtube.com"), entries.map { it.domain })
        assertEquals("abc=def", entries.first { it.name == "SAPISID" }.value)
        assertTrue(YoutubeCookies.hasSession(entries))

        val text = YoutubeCookies.render(entries)
        assertTrue(text.startsWith("# Netscape HTTP Cookie File\n"))
        assertTrue(text.contains(".youtube.com\tTRUE\t/\tTRUE\t${YoutubeCookies.EXPIRY}\tSAPISID\tabc=def\n"))
        assertTrue(text.contains(".google.com\tTRUE\t/\tTRUE\t${YoutubeCookies.EXPIRY}\t__Secure-1PSID\tsession-value\n"))
    }

    @Test
    fun `duplicate names from different YouTube URLs are deduped and sorted`() {
        val entries = YoutubeCookies.collect(
            listOf(
                ".youtube.com" to "LOGIN_INFO=old; SAPISID=sapi",
                ".youtube.com" to "LOGIN_INFO=new",
                ".google.com" to "SSID=ssid",
            ),
        )

        assertEquals(3, entries.size)
        assertEquals("new", entries.first { it.name == "LOGIN_INFO" }.value)
        val lines = YoutubeCookies.render(entries).trim().lines().drop(1)
        // Rows sort by domain first (.google.com before .youtube.com), then name.
        assertEquals(
            listOf("SSID", "LOGIN_INFO", "SAPISID"),
            lines.map { it.split('\t')[5] },
        )
    }

    @Test
    fun `malformed, foreign-domain and control-character cookies are dropped`() {
        val entries = YoutubeCookies.parseHeader(
            " =empty; novalue; SAPISID=ok; bad\nname=x; evil\tcookie=y; __Secure-3PSID=has\tcontrol",
            ".youtube.com",
        )

        assertEquals(listOf("SAPISID"), entries.map { it.name })
        assertFalse(YoutubeCookies.parseHeader("SID=value", "example.com").isNotEmpty())
        assertFalse(YoutubeCookies.hasSession(YoutubeCookies.parseHeader("VISITOR_INFO1_LIVE=only", ".youtube.com")))
        assertEquals("", YoutubeCookies.render(emptyList()))
    }

    @Test
    fun `sign-in detection recognises both legacy and secure Google session names`() {
        assertTrue(YoutubeCookies.hasSession(listOf(YoutubeCookies.Entry(".youtube.com", "SID", "x"))))
        assertTrue(YoutubeCookies.hasSession(listOf(YoutubeCookies.Entry(".google.com", "__Secure-3PSID", "x"))))
        assertTrue(YoutubeCookies.hasSession(listOf(YoutubeCookies.Entry(".youtube.com", "LOGIN_INFO", "x"))))
        assertFalse(YoutubeCookies.hasSession(listOf(YoutubeCookies.Entry(".youtube.com", "SID", ""))))
        assertFalse(YoutubeCookies.hasSession(listOf(YoutubeCookies.Entry(".youtube.com", "PREF", "x"))))
    }
}
