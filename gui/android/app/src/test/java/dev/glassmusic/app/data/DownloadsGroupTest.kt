package dev.glassmusic.app.data

import org.junit.Assert.assertEquals
import org.junit.Test

class DownloadsGroupTest {
    private fun entry(
        id: Int,
        title: String,
        artist: String = "Artist",
        album: String = "",
        folder: String = "",
    ) = Download(id, title, artist, album, 180.0, 1024, folder)

    @Test
    fun `groups by source folder with stable labels`() {
        val items = listOf(
            entry(1, "B", folder = "Playlists/Chill"),
            entry(2, "A", folder = "Playlists/Chill"),
            entry(3, "C"),
        )
        val groups = Downloads.group(items, DownloadGrouping.FOLDER)
        assertEquals(listOf("Playlists/Chill", "Unsorted"), groups.map { it.label })
        assertEquals(listOf("A", "B"), groups[0].items.map { it.title })
        assertEquals(listOf(3), groups[1].items.map { it.id })
    }

    @Test
    fun `album falls back to the song title`() {
        val items = listOf(entry(1, "Song", album = ""), entry(2, "Inside", album = "Album"))
        val groups = Downloads.group(items, DownloadGrouping.ALBUM)
        assertEquals(listOf("Album", "Song"), groups.map { it.label })
    }

    @Test
    fun `artist and song groups use readable fallbacks`() {
        val items = listOf(entry(1, "Song"), entry(2, "Other", artist = ""))
        assertEquals(listOf("Artist", "Unknown artist"), Downloads.group(items, DownloadGrouping.ARTIST).map { it.label })
        assertEquals(listOf("Other", "Song"), Downloads.group(items, DownloadGrouping.SONG).map { it.label })
    }
}
