package dev.glassmusic.app.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.glassmusic.app.data.Api
import dev.glassmusic.app.data.Follow
import dev.glassmusic.app.data.FollowUpdate
import dev.glassmusic.app.data.Playlist
import dev.glassmusic.app.data.Track
import dev.glassmusic.app.playback.Playback
import dev.glassmusic.app.ui.EmptyState
import dev.glassmusic.app.ui.ErrorLine
import dev.glassmusic.app.ui.GhostButton
import dev.glassmusic.app.ui.IconButton
import dev.glassmusic.app.ui.Loading
import dev.glassmusic.app.ui.Lucide
import dev.glassmusic.app.ui.McField
import dev.glassmusic.app.ui.Muted
import dev.glassmusic.app.ui.PrimaryButton
import dev.glassmusic.app.ui.ScreenBack
import dev.glassmusic.app.ui.ScreenTitle
import dev.glassmusic.app.ui.SectionLabel
import dev.glassmusic.app.ui.SettingCard
import dev.glassmusic.app.ui.SettingDivider
import dev.glassmusic.app.ui.TrackCover
import dev.glassmusic.app.ui.design.LocalDesign
import kotlinx.coroutines.launch

/** "2h ago" style label for a follow's last check. */
private fun ago(millis: Long): String {
    if (millis <= 0) return "not checked yet"
    val seconds = ((System.currentTimeMillis() - millis) / 1000).coerceAtLeast(0)
    return when {
        seconds < 90 -> "checked just now"
        seconds < 3600 -> "checked ${seconds / 60}m ago"
        seconds < 86400 -> "checked ${seconds / 3600}h ago"
        else -> "checked ${seconds / 86400}d ago"
    }
}

/**
 * Followed artists and playlists plus the inbox of new items. The server checks
 * everything every four hours; this screen only reads its state and toggles
 * what is followed.
 */
@Composable
fun FollowsScreen(onBack: () -> Unit, onOpenPlayer: () -> Unit) {
    val design = LocalDesign.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var follows by remember { mutableStateOf<List<Follow>?>(null) }
    var updates by remember { mutableStateOf<List<FollowUpdate>>(emptyList()) }
    var playlists by remember { mutableStateOf<List<Playlist>>(emptyList()) }
    var unseen by remember { mutableStateOf(0) }
    var artist by remember { mutableStateOf("") }
    var link by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    fun load() {
        scope.launch {
            Api.follows().fold(
                onSuccess = { follows = it },
                onFailure = {
                    follows = emptyList()
                    error = it.message ?: "Could not load your follows."
                },
            )
            Api.followUpdates().fold(
                onSuccess = { updates = it.updates; unseen = it.unseen },
                onFailure = { updates = emptyList() },
            )
            Api.playlists().fold(
                onSuccess = { playlists = it },
                onFailure = { playlists = emptyList() },
            )
        }
    }

    LaunchedEffect(Unit) { load() }

    fun followArtist() {
        val name = artist.trim()
        if (name.isEmpty() || busy) return
        busy = true
        scope.launch {
            Api.followArtist(name).fold(
                onSuccess = {
                    artist = ""
                    notice = "Following $name. New tracks will appear here."
                    error = null
                    load()
                },
                onFailure = { error = it.message ?: "Could not follow that artist." },
            )
            busy = false
        }
    }

    fun followPlaylist(id: Int, name: String) {
        if (busy) return
        busy = true
        scope.launch {
            Api.followPlaylist(id).fold(
                onSuccess = {
                    notice = "Following $name."
                    error = null
                    load()
                },
                onFailure = { error = it.message ?: "Could not follow that playlist." },
            )
            busy = false
        }
    }

    fun followLink() {
        val url = link.trim()
        if (url.isEmpty() || busy) return
        busy = true
        scope.launch {
            Api.followPlaylistUrl(url).fold(
                onSuccess = {
                    link = ""
                    notice = "Following that YouTube playlist."
                    error = null
                    load()
                },
                onFailure = { error = it.message ?: "That playlist link was not accepted." },
            )
            busy = false
        }
    }

    fun unfollow(follow: Follow) {
        if (busy) return
        busy = true
        scope.launch {
            Api.unfollow(follow.id).fold(
                onSuccess = {
                    notice = "Unfollowed ${follow.target}."
                    load()
                },
                onFailure = { error = it.message ?: "Could not unfollow." },
            )
            busy = false
        }
    }

    fun markRead() {
        if (busy) return
        busy = true
        scope.launch {
            Api.markFollowUpdatesRead().fold(
                onSuccess = { load() },
                onFailure = { error = it.message ?: "Could not mark the updates read." },
            )
            busy = false
        }
    }

    fun downloadUpdate(update: FollowUpdate) {
        if (busy) return
        busy = true
        scope.launch {
            Api.requestFollowUpdate(update.id).fold(
                onSuccess = {
                    notice = "Queued ${update.title.ifBlank { "that song" }}. " +
                        "It appears in the library when the download finishes."
                    error = null
                    load()
                },
                onFailure = { error = it.message ?: "Could not queue that download." },
            )
            busy = false
        }
    }

    LazyColumn(
        contentPadding = PaddingValues(design.screenPadding, 10.dp, design.screenPadding, 24.dp),
        verticalArrangement = Arrangement.spacedBy(9.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                ScreenBack(onBack)
                ScreenTitle(
                    "Following",
                    if (unseen > 0) "$unseen new item${if (unseen == 1) "" else "s"} since your last visit."
                    else "Checked every 4 hours for new tracks and playlist entries.",
                )
            }
        }
        error?.let { item { ErrorLine(it) } }
        notice?.let { item { Muted(it) } }

        if (follows == null) {
            item { Loading("Loading follows…") }
        } else {
            if (updates.isNotEmpty()) {
                item {
                    SectionLabel("New") {
                        if (unseen > 0) GhostButton("Mark read") { markRead() }
                    }
                }
                items(updates, key = { it.id }) { update ->
                    UpdateRow(
                        update,
                        onOpenPlayer = onOpenPlayer,
                        onDownload = { downloadUpdate(it) },
                        onOpenLink = { url ->
                            Api.externalUrl(url)?.let { safe ->
                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(safe)))
                            }
                        },
                    )
                }
            }

            item { SectionLabel("Follow an artist") }
            item {
                Column(
                    Modifier.fillMaxWidth().padding(horizontal = 4.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    McField(
                        value = artist,
                        onValueChange = { artist = it; error = null },
                        label = "Artist name",
                    )
                    PrimaryButton(
                        text = if (busy) "Working…" else "Follow artist",
                        enabled = artist.isNotBlank() && !busy,
                    ) { followArtist() }
                    Muted("The artist must already have a track in this library.", size = 12)
                }
            }

            item { SectionLabel("Follow a playlist") }
            item {
                SettingCard {
                    if (playlists.isEmpty()) {
                        Muted("No playlists yet. Create one in Playlists first.", size = 12)
                    } else {
                        playlists.forEachIndexed { index, playlist ->
                            if (index > 0) SettingDivider()
                            Row(
                                Modifier.fillMaxWidth().padding(vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        playlist.name,
                                        color = design.fg,
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.Medium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Muted("${playlist.count} tracks", size = 11)
                                }
                                GhostButton("Follow") { followPlaylist(playlist.id, playlist.name) }
                            }
                        }
                    }
                }
            }
            item {
                Column(
                    Modifier.fillMaxWidth().padding(horizontal = 4.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    McField(
                        value = link,
                        onValueChange = { link = it; error = null },
                        label = "YouTube playlist or channel link",
                    )
                    PrimaryButton(
                        text = if (busy) "Working…" else "Follow link",
                        enabled = link.isNotBlank() && !busy,
                    ) { followLink() }
                    Muted(
                        "YouTube playlists and channels are checked without downloading. " +
                            "New entries land in New, where you can add them to the library.",
                        size = 12,
                    )
                }
            }

            item { SectionLabel("Your follows") }
            if (follows!!.isEmpty()) {
                item {
                    EmptyState(
                        icon = Lucide.Inbox,
                        title = "Nothing followed",
                        body = "Follow an artist or a playlist above. The server checks it every four hours.",
                    )
                }
            } else {
                item {
                    SettingCard {
                        follows!!.forEachIndexed { index, follow ->
                            if (index > 0) SettingDivider()
                            Row(
                                Modifier.fillMaxWidth().padding(vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        follow.target,
                                        color = design.fg,
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.Medium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Muted(
                                        "${follow.kind} · ${ago(follow.lastChecked)}" +
                                            if (follow.unseen > 0) " · ${follow.unseen} new" else "",
                                        size = 11,
                                    )
                                    if (follow.lastError.isNotBlank()) {
                                        Text(
                                            follow.lastError,
                                            color = design.palette.error,
                                            fontSize = 10.sp,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                }
                                IconButton(Lucide.X) { unfollow(follow) }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun UpdateRow(
    update: FollowUpdate,
    onOpenPlayer: () -> Unit,
    onDownload: (FollowUpdate) -> Unit,
    onOpenLink: (String) -> Unit,
) {
    val design = LocalDesign.current
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(11.dp),
    ) {
        if (update.trackId != null) {
            TrackCover(Track(update.trackId, update.title, update.artist, "", 0.0))
        }
        Column(Modifier.weight(1f)) {
            Text(
                update.title.ifBlank { update.follow },
                color = design.fg,
                fontSize = 14.sp,
                fontWeight = FontWeight.Medium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                update.artist.ifBlank { "from ${update.follow}" },
                color = design.dim,
                fontSize = 11.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        when {
            update.trackId != null -> IconButton(Lucide.Play, tint = design.accentText) {
                Playback.play(
                    listOf(Track(update.trackId, update.title, update.artist, "", 0.0)),
                    0,
                )
                onOpenPlayer()
            }
            update.url.isNotBlank() -> Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                IconButton(Lucide.Download, tint = design.accentText) { onDownload(update) }
                IconButton(Lucide.Link) { onOpenLink(update.url) }
            }
        }
    }
}
