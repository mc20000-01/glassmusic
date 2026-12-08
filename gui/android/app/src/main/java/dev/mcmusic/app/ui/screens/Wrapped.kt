package dev.mcmusic.app.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.mcmusic.app.data.Api
import dev.mcmusic.app.data.Track
import dev.mcmusic.app.data.WrappedDetail
import dev.mcmusic.app.data.WrappedFeed
import dev.mcmusic.app.data.WrappedSnapshot
import dev.mcmusic.app.playback.Playback
import dev.mcmusic.app.ui.EmptyState
import dev.mcmusic.app.ui.ErrorLine
import dev.mcmusic.app.ui.GhostButton
import dev.mcmusic.app.ui.IconButton
import dev.mcmusic.app.ui.Loading
import dev.mcmusic.app.ui.Lucide
import dev.mcmusic.app.ui.Muted
import dev.mcmusic.app.ui.ScreenBack
import dev.mcmusic.app.ui.ScreenTitle
import dev.mcmusic.app.ui.SectionLabel
import dev.mcmusic.app.ui.SettingCard
import dev.mcmusic.app.ui.SwitchRow
import dev.mcmusic.app.ui.TrackCover
import dev.mcmusic.app.ui.design.LocalDesign
import dev.mcmusic.app.ui.design.mcSurface
import kotlinx.coroutines.launch

/**
 * Monthly and yearly listening recaps. Opting in lets the server build the
 * snapshots; the list below shows what is already published, and a snapshot
 * opens into its top tracks, artists and share controls.
 */
@Composable
fun WrappedScreen(onBack: () -> Unit, onOpenPlayer: () -> Unit) {
    val design = LocalDesign.current
    val scope = rememberCoroutineScope()
    var feed by remember { mutableStateOf<WrappedFeed?>(null) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var selected by remember { mutableStateOf<WrappedSnapshot?>(null) }
    var detail by remember { mutableStateOf<WrappedDetail?>(null) }
    var detailLoading by remember { mutableStateOf(false) }

    fun load() {
        loading = true
        scope.launch {
            Api.wrapped().fold(
                onSuccess = { feed = it; error = null },
                onFailure = { error = it.message ?: "Could not load Wrapped." },
            )
            loading = false
        }
    }

    LaunchedEffect(Unit) { load() }

    fun setEnabled(enabled: Boolean) {
        busy = true
        scope.launch {
            Api.setWrappedEnabled(enabled).fold(
                onSuccess = {
                    feed = it
                    error = null
                    notice = if (enabled) {
                        "Wrapped is on. Your first recap appears after a full month."
                    } else {
                        "Wrapped is off. Existing recaps stay until you delete your account."
                    }
                },
                onFailure = { error = it.message ?: "Could not change the setting." },
            )
            busy = false
        }
    }

    fun open(snapshot: WrappedSnapshot) {
        selected = snapshot
        detail = null
        detailLoading = true
        scope.launch {
            Api.wrappedDetail(snapshot.id).fold(
                onSuccess = { detail = it },
                onFailure = { error = it.message ?: "Could not open that recap." },
            )
            detailLoading = false
        }
    }

    fun share(snapshot: WrappedSnapshot, share: Boolean) {
        busy = true
        scope.launch {
            Api.shareWrapped(snapshot.id, share).fold(
                onSuccess = { url ->
                    feed = feed?.copy(
                        snapshots = feed!!.snapshots.map {
                            if (it.id == snapshot.id) {
                                it.copy(shared = share, shareUrl = url)
                            } else {
                                it
                            }
                        },
                    )
                    selected = selected?.copy(shared = share, shareUrl = url)
                    detail = detail?.copy(shareUrl = url)
                    notice = if (share) "Share link created." else "Share link revoked."
                },
                onFailure = { error = it.message ?: "Could not change the share link." },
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
                    "Wrapped",
                    "Your listening, recapped monthly and yearly.",
                )
            }
        }
        error?.let { item { ErrorLine(it) } }
        notice?.let { item { Muted(it) } }
        if (loading && feed == null) item { Loading("Loading recaps…") }

        feed?.let { current ->
            item {
                SettingCard {
                    SwitchRow(
                        "Wrapped",
                        "Build a private recap at the end of each month and year.",
                        icon = Lucide.Sparkles,
                        checked = current.enabled,
                        onChange = { if (!busy) setEnabled(it) },
                    )
                }
            }
            item {
                Muted(
                    "Recaps use ${current.timezone.ifBlank { "the server timezone" }}. " +
                        "The current recap and the two before it are kept.",
                    size = 12,
                )
            }

            if (selected == null) {
                if (!current.enabled) {
                    item {
                        EmptyState(
                            icon = Lucide.Sparkles,
                            title = "Wrapped is off",
                            body = "Turn it on above. The server builds each recap once and keeps it private unless you share it.",
                            actionLabel = "Turn on Wrapped",
                            onAction = { setEnabled(true) },
                        )
                    }
                } else if (current.snapshots.isEmpty()) {
                    item {
                        EmptyState(
                            icon = Lucide.Clock,
                            title = "No recap yet",
                            body = "Your first monthly recap appears on the 1st, covering the month that just ended.",
                        )
                    }
                } else {
                    item { SectionLabel("Your recaps") }
                    items(current.snapshots, key = { it.id }) { snapshot ->
                        WrappedCard(snapshot) { open(snapshot) }
                    }
                }
            } else {
                item {
                    val snapshot = selected!!
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        GhostButton("All recaps") {
                            selected = null
                            detail = null
                        }
                        Box(Modifier.weight(1f))
                        GhostButton(if (snapshot.shared) "Stop sharing" else "Share", danger = snapshot.shared) {
                            if (!busy) share(snapshot, !snapshot.shared)
                        }
                    }
                }
                if (detailLoading) item { Loading("Opening recap…") }
                detail?.let { data ->
                    item { SectionLabel(data.label.ifBlank { selected!!.label }) }
                    item { PersonaCard(data) }
                    if (data.topTracks.isNotEmpty()) {
                        item { SectionLabel("Top tracks") }
                        val playable = data.topTracks.map {
                            Track(it.id, it.title, it.artist, "", 0.0)
                        }
                        items(data.topTracks, key = { it.id }) { entry ->
                            Row(
                                Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 5.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(11.dp),
                            ) {
                                TrackCover(playable.first { it.id == entry.id })
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        entry.title,
                                        color = design.fg,
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.Medium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        entry.artist,
                                        color = design.dim,
                                        fontSize = 11.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                Text(
                                    "${entry.plays} plays",
                                    color = design.dim,
                                    fontSize = 11.sp,
                                )
                                IconButton(Lucide.Play, tint = design.accentText) {
                                    Playback.play(playable, data.topTracks.indexOf(entry))
                                    onOpenPlayer()
                                }
                            }
                        }
                    }
                    if (data.topArtists.isNotEmpty()) {
                        item { SectionLabel("Top artists") }
                        data.topArtists.forEach { artist ->
                            Row(
                                Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    artist.name,
                                    color = design.fg,
                                    fontSize = 14.sp,
                                    modifier = Modifier.weight(1f),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    "${artist.plays} plays · ${artist.tracks} tracks",
                                    color = design.dim,
                                    fontSize = 11.sp,
                                )
                            }
                        }
                    }
                    if (data.newArtists.isNotEmpty()) {
                        item { SectionLabel("New this period") }
                        item {
                            Muted(data.newArtists.joinToString(" · "), size = 12)
                        }
                    }
                    if (data.shareUrl.isNotBlank()) {
                        item { SectionLabel("Public link") }
                        item {
                            Text(
                                data.shareUrl,
                                color = design.accentText,
                                fontSize = 12.sp,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun WrappedCard(snapshot: WrappedSnapshot, onClick: () -> Unit) {
    val design = LocalDesign.current
    Column(
        Modifier
            .fillMaxWidth()
            .mcSurface(RoundedCornerShape(design.cardRadius))
            .clickable { onClick() }
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                snapshot.label.ifBlank { snapshot.periodKey },
                color = design.fg,
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.weight(1f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                snapshot.kind.uppercase(),
                color = design.accentText,
                fontSize = 10.sp,
                fontWeight = FontWeight.SemiBold,
            )
        }
        Text(
            "${snapshot.minutes} minutes · ${snapshot.plays} plays · " +
                "${snapshot.artists} artists",
            color = design.dim,
            fontSize = 12.sp,
        )
        if (snapshot.personaTitle.isNotBlank()) {
            Text(
                snapshot.personaTitle,
                color = design.accentText,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
            )
        }
        Muted(
            when {
                snapshot.shared -> "Shared publicly"
                snapshot.personaBlurb.isNotBlank() -> snapshot.personaBlurb
                else -> "Only you can see this recap."
            },
            size = 11,
        )
    }
}

@Composable
private fun PersonaCard(data: WrappedDetail) {
    val design = LocalDesign.current
    Column(
        Modifier.fillMaxWidth().mcSurface().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(
            data.personaTitle.ifBlank { "Listener" },
            color = design.accentText,
            fontSize = 16.sp,
            fontWeight = FontWeight.Bold,
        )
        if (data.personaBlurb.isNotBlank()) {
            Muted(data.personaBlurb, size = 12)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Text("${data.minutes} min", color = design.fg, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            Text("${data.plays} plays", color = design.fg, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            Text(
                "${(data.completionRate * 100).toInt()}% finished",
                color = design.fg,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}
