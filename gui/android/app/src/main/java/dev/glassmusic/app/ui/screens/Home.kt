package dev.glassmusic.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.glassmusic.app.data.Account
import dev.glassmusic.app.data.AlbumSummary
import dev.glassmusic.app.data.Api
import dev.glassmusic.app.data.ArtistSummary
import dev.glassmusic.app.data.HomeFeed
import dev.glassmusic.app.data.LibraryState
import dev.glassmusic.app.data.Track
import dev.glassmusic.app.playback.Playback
import dev.glassmusic.app.ui.Cover
import dev.glassmusic.app.ui.EmptyState
import dev.glassmusic.app.ui.ErrorLine
import dev.glassmusic.app.ui.Loading
import dev.glassmusic.app.ui.Lucide
import dev.glassmusic.app.ui.MediaCard
import dev.glassmusic.app.ui.SectionLabel
import dev.glassmusic.app.ui.ScreenTitle
import dev.glassmusic.app.ui.SettingCard
import dev.glassmusic.app.ui.SettingDivider
import dev.glassmusic.app.ui.SettingRow
import dev.glassmusic.app.ui.TrackRow
import dev.glassmusic.app.ui.visibleTracks
import dev.glassmusic.app.ui.design.LocalDesign
import dev.glassmusic.app.ui.formatDuration

/**
 * The signed-in feed the website shows. Recently added and all-tracks sections
 * fall back to public endpoints, so a fresh install is useful before signing in.
 */
@Composable
fun HomeScreen(
    onOpenSearch: () -> Unit,
    onOpenPlayer: () -> Unit,
    onOpenRewind: () -> Unit = {},
    onOpenFollows: () -> Unit = {},
) {
    val design = LocalDesign.current
    val me = Account.me
    var feed by remember { mutableStateOf<HomeFeed?>(null) }
    var recent by remember { mutableStateOf<List<Track>>(emptyList()) }
    var errors by remember { mutableStateOf<List<String>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var reload by remember { mutableIntStateOf(0) }
    var album by remember { mutableStateOf<AlbumSummary?>(null) }
    var artist by remember { mutableStateOf<ArtistSummary?>(null) }

    LaunchedEffect(reload, me != null, LibraryState.revision) {
        loading = true
        val failures = mutableListOf<String>()
        if (me != null) {
            Api.home().fold(
                onSuccess = { feed = it },
                onFailure = { failures += "Home feed: ${it.message ?: "unavailable"}" },
            )
            Api.tracks(limit = 60).fold(
                onSuccess = { recent = it },
                onFailure = { failures += "Library: ${it.message ?: "unavailable"}" },
            )
        } else {
            feed = null
            recent = emptyList()
        }
        errors = failures
        loading = false
    }

    val shownRecent = recent.visibleTracks()

    LazyColumn(
        contentPadding = PaddingValues(
            start = design.screenPadding,
            end = design.screenPadding,
            top = 10.dp,
            bottom = 24.dp,
        ),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            ScreenTitle(
                if (me != null) "Hi, ${me.username}" else "glassmusic",
                subtitle = when {
                    feed?.sections?.isNotEmpty() == true ->
                        "A shelf built from your listening, the live room and what just landed."
                    me != null -> "Your library, the live room and what just landed."
                    else -> "Sign in for playlists, downloads and a feed built from your listening."
                },
            )
        }

        if (me != null) {
            item {
                SettingCard {
                    SettingRow(
                        "Rewind",
                        "Monthly and yearly listening recaps",
                        icon = Lucide.Sparkles,
                        onClick = onOpenRewind,
                    )
                    SettingDivider()
                    SettingRow(
                        "Following",
                        "Artists and playlists checked every 4 hours",
                        icon = Lucide.Inbox,
                        onClick = onOpenFollows,
                    )
                }
            }
        }

        if (loading) item { Loading("Building your feed…") }
        errors.forEach { message -> item { ErrorLine(message) } }

        feed?.sections?.forEach { section ->
            item { SectionLabel(section.title) }
            item {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(section.tracks, key = { it.id }) { track ->
                        TrackCard(track, onPlay = {
                            Playback.play(section.tracks, section.tracks.indexOf(track))
                            onOpenPlayer()
                        })
                    }
                }
            }
        }

        if (!feed?.albums.isNullOrEmpty()) {
            item { SectionLabel("Recently added") }
            item {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(feed!!.albums, key = { it.album }) { entry ->
                        MediaCard(
                            title = entry.album,
                            subtitle = entry.artist,
                            coverUrl = albumCoverUrl(entry.coverId),
                            onClick = { album = entry },
                        )
                    }
                }
            }
        }

        if (me != null) {
            item { SectionLabel("All tracks") }
            if (shownRecent.isEmpty() && !loading) {
                item {
                    EmptyState(
                        icon = Lucide.Library,
                        title = "No tracks yet",
                        body = "The server has not returned any tracks.",
                        actionLabel = "Retry",
                        onAction = { reload++ },
                    )
                }
            }
        }
        items(shownRecent, key = { it.id }) { track ->
            TrackRow(track, menu = true, onClick = {
                Playback.play(shownRecent, shownRecent.indexOf(track))
                onOpenPlayer()
            }, onOpenArtist = { name ->
                artist = ArtistSummary(name, 0, 0, track.id)
            })
        }
    }

    album?.let { entry ->
        CollectionSheet(
            kind = CollectionKind.Album,
            name = entry.album,
            onDismiss = { album = null },
            onOpenPlayer = onOpenPlayer,
        )
    }
    artist?.let { entry ->
        CollectionSheet(
            kind = CollectionKind.Artist,
            name = entry.artist,
            onDismiss = { artist = null },
            onOpenPlayer = onOpenPlayer,
        )
    }
}

@Composable
private fun TrackCard(track: Track, onPlay: () -> Unit) {
    val design = LocalDesign.current
    Column(
        Modifier.width(132.dp).clip(RoundedCornerShape(design.cardRadius)).clickable { onPlay() },
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box {
            Cover(
                url = dev.glassmusic.app.ui.trackCoverUrl(track.id),
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier.size(132.dp),
                fallback = design.accentSoft,
            )
            Box(
                Modifier.align(Alignment.BottomEnd).padding(6.dp).size(24.dp).clip(CircleShape)
                    .background(design.accent),
                Alignment.Center,
            ) {
                dev.glassmusic.app.ui.LucideIcon(Lucide.Play, design.onAccent, size = 11.dp)
            }
        }
        Text(track.title, color = design.fg, fontSize = 12.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(
            "${track.artist} · ${formatDuration(track.duration)}",
            color = design.dim, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
        )
    }
}

fun albumCoverUrl(coverId: Int?): String = coverId?.let { Api.url("/api/tracks/$it/cover") } ?: ""
