package dev.glassmusic.app.data

import org.junit.Assert.assertEquals
import org.junit.Test

class UpdateStatusTest {
    private val now = 1_700_000_000_000L

    @Test
    fun `checked ages round down to readable units`() {
        assertEquals("just now", checkedAgo(now, now))
        assertEquals("just now", checkedAgo(now - 59_000L, now))
        assertEquals("1 min ago", checkedAgo(now - 60_000L, now))
        assertEquals("59 min ago", checkedAgo(now - 3_599_000L, now))
        assertEquals("1 h ago", checkedAgo(now - 3_600_000L, now))
        assertEquals("23 h ago", checkedAgo(now - 86_399_000L, now))
        assertEquals("1 d ago", checkedAgo(now - 86_400_000L, now))
        assertEquals("2 d ago", checkedAgo(now - 2 * 86_400_000L, now))
    }

    @Test
    fun `future timestamps and clock jumps never show negative ages`() {
        assertEquals("just now", checkedAgo(now + 5_000L, now))
        assertEquals("just now", checkedAgo(0L, 0L))
    }

    @Test
    fun `summary prefers checking, then failure, then an available build`() {
        assertEquals(
            "checking the server…",
            updateSummary(true, "4.4.0", "boom", now - 1_000L, now),
        )
        assertEquals(
            "Could not check for updates — tap to retry",
            updateSummary(false, "4.4.0", "no connection", now - 1_000L, now),
        )
        assertEquals(
            "Update available: 4.4.0",
            updateSummary(false, "4.4.0", null, now - 1_000L, now),
        )
    }

    @Test
    fun `summary shows the last check time when up to date`() {
        assertEquals(
            "You are on the newest build · checked 5 min ago",
            updateSummary(false, null, null, now - 300_000L, now),
        )
        assertEquals(
            "Tap to check for updates",
            updateSummary(false, null, null, 0L, now),
        )
    }
}
