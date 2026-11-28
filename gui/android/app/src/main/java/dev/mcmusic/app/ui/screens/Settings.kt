package dev.mcmusic.app.ui.screens

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings as AndroidSettings
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.mcmusic.app.BuildConfig
import dev.mcmusic.app.data.Account
import dev.mcmusic.app.data.Api
import dev.mcmusic.app.data.AppUpdate
import dev.mcmusic.app.data.IconStroke
import dev.mcmusic.app.data.AutoDownload
import dev.mcmusic.app.data.Downloads
import dev.mcmusic.app.data.DownloadSource
import dev.mcmusic.app.data.LinkEvents
import dev.mcmusic.app.data.LinkStatus
import dev.mcmusic.app.data.Prefs
import dev.mcmusic.app.data.Updater
import dev.mcmusic.app.ui.ErrorLine
import dev.mcmusic.app.ui.GhostButton
import dev.mcmusic.app.ui.IconButton
import dev.mcmusic.app.ui.Lucide
import dev.mcmusic.app.ui.McField
import dev.mcmusic.app.ui.Muted
import dev.mcmusic.app.ui.ScreenTitle
import dev.mcmusic.app.ui.SectionLabel
import dev.mcmusic.app.ui.SettingCard
import dev.mcmusic.app.ui.SettingDivider
import dev.mcmusic.app.ui.SettingRow
import dev.mcmusic.app.ui.SwitchRow
import dev.mcmusic.app.playback.Playback
import dev.mcmusic.app.ui.design.DesignLanguage
import dev.mcmusic.app.ui.design.DynamicColour
import dev.mcmusic.app.ui.design.LocalDesign
import dev.mcmusic.app.ui.design.Palettes
import dev.mcmusic.app.ui.formatBytes
import dev.mcmusic.app.widget.Widgets
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Settings is the web client's account + preferences page: who you are, which
 * server you talk to, motion, download rules and local storage. The admin entry
 * only appears for admins, and signing out drops the shell back to Home.
 */
@Composable
fun SettingsScreen(onAdmin: () -> Unit, onSignedOut: () -> Unit) {
    val design = LocalDesign.current
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val me = Account.me

    var error by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var palettePicker by remember { mutableStateOf(false) }
    var iconStrokePicker by remember { mutableStateOf(false) }
    var addSource by remember { mutableStateOf(false) }

    var server by remember { mutableStateOf(Prefs.server) }
    var email by remember { mutableStateOf("") }
    var oldPassword by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var showAccountTools by remember { mutableStateOf(false) }

    var update by remember { mutableStateOf<AppUpdate?>(null) }
    var checking by remember { mutableStateOf(false) }
    var downloading by remember { mutableStateOf(false) }
    var progress by remember { mutableIntStateOf(0) }
    var updateError by remember { mutableStateOf<String?>(null) }

    var roturStatus by remember { mutableStateOf<LinkStatus?>(null) }
    var discordStatus by remember { mutableStateOf<LinkStatus?>(null) }
    var linking by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(me?.id) { email = me?.email.orEmpty() }

    fun loadLinkStatus() {
        scope.launch {
            roturStatus = Api.linkStatus("rotur").getOrNull()
            discordStatus = Api.linkStatus("discord").getOrNull()
        }
    }

    // The browser hands the finished OAuth flow back through mcmusic://oauth.
    LaunchedEffect(LinkEvents.revision) { loadLinkStatus() }

    fun beginLink(provider: String) {
        linking = provider
        scope.launch {
            Api.linkTicket(provider).fold(
                onSuccess = { ticket ->
                    val url = Api.linkAuthorizeUrl(provider, ticket)
                    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
                        .onFailure { error = it.message ?: "no browser available" }
                },
                onFailure = { error = it.message ?: "could not start linking" },
            )
            linking = null
        }
    }

    fun finishUnlink(provider: String) {
        linking = provider
        scope.launch {
            Api.unlink(provider).fold(
                onSuccess = {
                    notice = when (provider) {
                        "rotur" -> "Rotur account unlinked."
                        else -> "Discord account unlinked."
                    }
                    loadLinkStatus()
                },
                onFailure = { error = it.message ?: "could not unlink" },
            )
            linking = null
        }
    }

    fun openUrl(url: String) {
        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
            .onFailure { error = it.message ?: "no browser available" }
    }

    fun linkSubtitle(status: LinkStatus?): String = when {
        status == null -> "Status unavailable — pull to retry"
        !status.configured -> "Not configured on this server"
        status.linked && status.username != null -> "Linked as ${status.username}"
        status.linked -> "Linked"
        status.reason.isNotBlank() -> "Not linked · ${status.reason}"
        else -> "Not linked — connect to share activity"
    }

    fun checkUpdate() {
        checking = true
        updateError = null
        scope.launch {
            Updater.check().fold(
                onSuccess = { update = it },
                onFailure = { updateError = it.message ?: "could not check for updates" },
            )
            checking = false
        }
    }

    fun installUpdate() {
        val found = update ?: return
        downloading = true
        progress = 0
        updateError = null
        scope.launch {
            Updater.download(context, found) { progress = it }.fold(
                onSuccess = { file ->
                    runCatching { Updater.install(context, file) }
                        .onFailure { updateError = it.message ?: "could not start the installer" }
                    downloading = false
                },
                onFailure = {
                    updateError = it.message ?: "download failed"
                    downloading = false
                },
            )
        }
    }

    LaunchedEffect(Unit) { checkUpdate() }
    LaunchedEffect(Unit) { loadStatusLyricsFromServer() }

    LazyColumn(
        contentPadding = PaddingValues(design.screenPadding, 10.dp, design.screenPadding, 32.dp),
        verticalArrangement = Arrangement.spacedBy(9.dp),
    ) {
        item { ScreenTitle("Settings", "Account, server and this device.") }
        error?.let { item { ErrorLine(it) } }
        notice?.let { item { Muted(it) } }

        item { SectionLabel("Account") }
        if (me != null) {
            item {
                SettingCard {
                    SettingRow("Signed in as ${me.username}", me.email ?: "no email on file", icon = Lucide.User)
                    SettingDivider()
                    SettingRow("Account tools", "Email and password", icon = Lucide.Lock) {
                        GhostButton(if (showAccountTools) "Hide" else "Open") { showAccountTools = !showAccountTools }
                    }
                }
            }
            if (showAccountTools) {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        McField(email, { email = it }, "Email", keyboard = KeyboardOptions(keyboardType = KeyboardType.Email))
                        GhostButton("Save email") {
                            scope.launch {
                                Api.setEmail(email.trim()).fold(
                                    onSuccess = { Account.refresh(); notice = "Email saved." },
                                    onFailure = { error = it.message ?: "could not save the email" },
                                )
                            }
                        }
                        McField(oldPassword, { oldPassword = it }, "Current password", password = true)
                        McField(newPassword, { newPassword = it }, "New password", password = true)
                        GhostButton("Change password") {
                            scope.launch {
                                Api.changePassword(oldPassword, newPassword).fold(
                                    onSuccess = {
                                        oldPassword = ""; newPassword = ""
                                        notice = "Password changed."
                                    },
                                    onFailure = { error = it.message ?: "could not change the password" },
                                )
                            }
                        }
                    }
                }
            }
            if (Account.isAdmin) {
                item {
                    SettingCard {
                        SettingRow("Admin", "Users, invites and the download queue", icon = Lucide.Server, onClick = onAdmin)
                    }
                }
            }
            item {
                SettingCard {
                    SettingRow(
                        "Sign out",
                        danger = true,
                        icon = Lucide.LogOut,
                        onClick = {
                            scope.launch {
                                Account.signOut()
                                onSignedOut()
                            }
                        },
                    )
                }
            }
        }

        item { SectionLabel("Server") }
        item {
            SettingCard {
                SettingRow(
                    "Server URL",
                    icon = Lucide.Server,
                    value = Prefs.server,
                )
                SettingDivider()
                SettingRow(
                    "App version",
                    icon = Lucide.Info,
                    value = "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})",
                )
            }
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                McField(server, { server = it }, "Server URL", keyboard = KeyboardOptions(keyboardType = KeyboardType.Uri))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    GhostButton("Save server") {
                        Prefs.saveServer(server)
                        server = Prefs.server
                        notice = "Server saved. Restart the app if the session does not follow."
                    }
                    GhostButton("Reset default") {
                        Prefs.saveServer(Prefs.DEFAULT_SERVER)
                        server = Prefs.server
                    }
                }
            }
        }

        item { SectionLabel("Appearance") }
        item {
            SettingCard {
                SettingRow(
                    "Palette",
                    "Five families, System, and wallpaper on Android 12+",
                    icon = Lucide.Palette,
                    value = when (Prefs.palette) {
                        DynamicColour.WALLPAPER -> "Wallpaper"
                        Palettes.AUTO -> "System (${DynamicColour.resolve(Prefs.palette, isSystemInDarkTheme()).label})"
                        else -> DynamicColour.resolve(Prefs.palette, isSystemInDarkTheme()).label
                    },
                    onClick = { palettePicker = true },
                )
                SettingDivider()
                SwitchRow(
                    "Colour from cover",
                    "Blend your theme with shades from the playing artwork; sleeves stay unchanged",
                    icon = Lucide.Image,
                    checked = Prefs.dynamicColour,
                    onChange = { Prefs.saveDynamicColour(it) },
                )
                SettingDivider()
                SettingRow(
                    "Icon width",
                    "Lucide outline thickness; filled icons are not available",
                    icon = Lucide.Pencil,
                    value = Prefs.iconStroke.label,
                    onClick = { iconStrokePicker = true },
                )
                SettingDivider()
                SettingRow(
                    "Design language",
                    "One shared layout in this build",
                    icon = Lucide.Compass,
                    value = DesignLanguage.from(Prefs.language).label,
                    onClick = { Prefs.saveLanguage(DesignLanguage.Flufi.id) },
                )
                SettingDivider()
                SwitchRow(
                    "Show song covers",
                    "Artwork in lists and tiles",
                    icon = Lucide.Image,
                    checked = Prefs.showCovers,
                    onChange = { Prefs.saveShowCovers(it) },
                )
                SettingDivider()
                SwitchRow(
                    "Hide explicit tracks",
                    "Filters tracks flagged explicit by the server",
                    icon = Lucide.EyeOff,
                    checked = Prefs.hideExplicit,
                    onChange = { Prefs.saveHideExplicit(it) },
                )
            }
        }
        item {
            if (palettePicker) {
                val activeId = Palettes.resolve(Prefs.palette, isSystemInDarkTheme()).id
                val activeFamily = Palettes.families.firstOrNull {
                    it.light.id == activeId || it.dark.id == activeId
                }?.id
                AlertDialog(
                    onDismissRequest = { palettePicker = false },
                    title = { Text("Palette") },
                    text = {
                        Column {
                            Palettes.families.forEach { option ->
                                TextButton(onClick = {
                                    Prefs.savePalette(option.id)
                                    Widgets.refresh(context)
                                    palettePicker = false
                                }) {
                                    Text(
                                        if (activeFamily == option.id) "${option.label} (selected)"
                                        else option.label
                                    )
                                }
                            }
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                                TextButton(onClick = {
                                    DynamicColour.refreshWallpaper(context)
                                    Prefs.savePalette(DynamicColour.WALLPAPER)
                                    Widgets.refresh(context)
                                    palettePicker = false
                                }) {
                                    Text(
                                        if (Prefs.palette == DynamicColour.WALLPAPER) "Wallpaper (selected)"
                                        else "Wallpaper"
                                    )
                                }
                            }
                            TextButton(onClick = {
                                Prefs.savePalette(Palettes.AUTO)
                                Widgets.refresh(context)
                                palettePicker = false
                            }) {
                                Text(if (Prefs.palette == Palettes.AUTO) "System (selected)" else "System")
                            }
                        }
                    },
                    confirmButton = { TextButton(onClick = { palettePicker = false }) { Text("Done") } },
                )
            }
            if (iconStrokePicker) {
                AlertDialog(
                    onDismissRequest = { iconStrokePicker = false },
                    title = { Text("Icon width") },
                    text = {
                        Column {
                            IconStroke.choices.forEach { option ->
                                TextButton(onClick = {
                                    Prefs.saveIconStroke(option)
                                    iconStrokePicker = false
                                }) {
                                    Text(
                                        if (Prefs.iconStroke == option) "${option.label} (selected)"
                                        else option.label
                                    )
                                }
                            }
                        }
                    },
                    confirmButton = { TextButton(onClick = { iconStrokePicker = false }) { Text("Done") } },
                )
            }
            if (addSource) {
                AddSourceDialog(
                    dismiss = { addSource = false },
                    add = { source ->
                        Prefs.saveDownloadSources(Prefs.downloadSources + source)
                        addSource = false
                        scope.launch { AutoDownload.runIfAllowed(force = true) }
                    },
                )
            }
        }

        item { SectionLabel("Social") }
        item {
            SettingCard {
                SwitchRow(
                    "Rotur activity",
                    icon = Lucide.Server,
                    checked = Prefs.roturActivity,
                    onChange = { enabled ->
                        Prefs.saveRoturActivity(enabled)
                        Playback.activitySettingChanged()
                    },
                )
                SettingDivider()
                SwitchRow(
                    "Discord activity",
                    icon = Lucide.MessageCircle,
                    checked = Prefs.discordActivity,
                    onChange = { enabled ->
                        Prefs.saveDiscordActivity(enabled)
                        Playback.activitySettingChanged()
                    },
                )
                SettingDivider()
                SwitchRow(
                    "Rotur status lyrics",
                    "Adds a short lyric excerpt to the Rotur status text",
                    icon = Lucide.Music,
                    checked = Prefs.roturLyrics,
                    onChange = { enabled ->
                        Prefs.saveStatusLyrics(enabled, Prefs.discordLyrics)
                        scope.launch {
                            saveStatusLyricsOnServer(Prefs.roturLyrics, Prefs.discordLyrics)
                                .onFailure { error = it.message ?: "could not save status lyrics" }
                        }
                    },
                )
                SettingDivider()
                SwitchRow(
                    "Discord status lyrics",
                    "Adds a short lyric excerpt to Discord activity details",
                    icon = Lucide.MessageCircle,
                    checked = Prefs.discordLyrics,
                    onChange = { enabled ->
                        Prefs.saveStatusLyrics(Prefs.roturLyrics, enabled)
                        scope.launch {
                            saveStatusLyricsOnServer(Prefs.roturLyrics, Prefs.discordLyrics)
                                .onFailure { error = it.message ?: "could not save status lyrics" }
                        }
                    },
                )
                if (Prefs.roturLyrics || Prefs.discordLyrics) {
                    SettingDivider()
                    SettingRow(
                        "Status preview",
                        "Artist — Song · ♫ first lyric line from this track…",
                        icon = Lucide.Sparkles,
                    )
                }
                SettingDivider()
                SettingRow(
                    "Rotur account",
                    linkSubtitle(roturStatus),
                    icon = Lucide.Link,
                    trailing = {
                        GhostButton(
                            if (linking == "rotur") "Working…"
                            else if (roturStatus?.linked == true) "Unlink"
                            else "Connect",
                            danger = roturStatus?.linked == true,
                        ) {
                            if (roturStatus?.linked == true) finishUnlink("rotur") else beginLink("rotur")
                        }
                    },
                )
                SettingDivider()
                SettingRow(
                    "Discord account",
                    linkSubtitle(discordStatus),
                    icon = Lucide.Link,
                    trailing = {
                        GhostButton(
                            if (linking == "discord") "Working…"
                            else if (discordStatus?.linked == true) "Unlink"
                            else "Connect",
                            danger = discordStatus?.linked == true,
                        ) {
                            if (discordStatus?.linked == true) finishUnlink("discord") else beginLink("discord")
                        }
                    },
                )
                SettingDivider()
                SettingRow(
                    "Rotur on the web",
                    "rotur.dev",
                    icon = Lucide.Compass,
                    onClick = { openUrl("https://rotur.dev") },
                )
                SettingDivider()
                SettingRow(
                    "Discord on the web",
                    "discord.com",
                    icon = Lucide.MessageCircle,
                    onClick = { openUrl("https://discord.com") },
                )
            }
        }

        item { SectionLabel("Auto-download") }
        item {
            SettingCard {
                SwitchRow(
                    "Keep Faves offline",
                    "Saves the metrics-ranked top songs on this device",
                    icon = Lucide.Radio,
                    checked = Prefs.autoFaves,
                    onChange = {
                        Prefs.saveAutoFaves(it)
                        if (it) scope.launch { AutoDownload.runIfAllowed(force = true) }
                    },
                )
                SettingDivider()
                SettingRow(
                    "Faves connection",
                    "Wi-Fi only, stable connection, or any connection",
                    icon = Lucide.Wifi,
                    value = networkLabel(Prefs.autoFavesNetwork),
                    onClick = {
                        val next = when (Prefs.autoFavesNetwork) {
                            "wifi" -> "stable"
                            "stable" -> "any"
                            else -> "wifi"
                        }
                        Prefs.saveAutoFavesNetwork(next)
                    },
                )
                Prefs.downloadSources.forEachIndexed { index, source ->
                    SettingDivider()
                    SettingRow(
                        source.name,
                        icon = Lucide.Download,
                        value = networkLabel(source.network),
                        onClick = {
                            val next = when (source.network) {
                                "wifi" -> "stable"
                                "stable" -> "any"
                                else -> "wifi"
                            }
                            Prefs.saveDownloadSources(
                                Prefs.downloadSources.toMutableList().also { it[index] = source.copy(network = next) },
                            )
                        },
                        trailing = {
                            IconButton(Lucide.Trash) {
                                Prefs.saveDownloadSources(Prefs.downloadSources.filterIndexed { i, _ -> i != index })
                            }
                        },
                    )
                }
                SettingDivider()
                SettingRow(
                    "Add a source",
                    "Keep a playlist, artist, album or Likes offline",
                    icon = Lucide.ListPlus,
                    onClick = { addSource = true },
                )
                if (Prefs.downloadSources.isNotEmpty()) {
                    SettingDivider()
                    SettingRow(
                        "Sync now",
                        "Respects each source's connection rule",
                        icon = Lucide.RefreshCw,
                        onClick = { scope.launch { AutoDownload.runIfAllowed(force = true) } },
                    )
                }
            }
        }

        item { SectionLabel("Playback and data") }
        item {
            SettingCard {
                SwitchRow(
                    "Playful motion",
                    icon = Lucide.RefreshCw,
                    checked = Prefs.playfulMotion,
                    onChange = { Prefs.savePlayfulMotion(it) },
                )
                SettingDivider()
                SwitchRow(
                    "Download over Wi-Fi only",
                    "Blocks downloads on mobile data.",
                    icon = Lucide.Wifi,
                    checked = Prefs.wifiOnly,
                    onChange = { Prefs.saveWifiOnly(it) },
                )
                SettingDivider()
                SettingRow(
                    "Downloads",
                    "${Downloads.items.size} tracks · ${formatBytes(Downloads.totalBytes())}",
                    icon = Lucide.HardDrive,
                )
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    SettingDivider()
                    SettingRow(
                        "Notifications",
                        "Keep music playing when the screen is off",
                        icon = Lucide.Info,
                        onClick = {
                            runCatching {
                                context.startActivity(
                                    Intent(AndroidSettings.ACTION_APP_NOTIFICATION_SETTINGS)
                                        .putExtra(AndroidSettings.EXTRA_APP_PACKAGE, context.packageName),
                                )
                            }
                        },
                    )
                }
            }
        }

        item { SectionLabel("Update") }
        item {
            SettingCard {
                SettingRow(
                    "Version",
                    if (checking) "checking the server…"
                    else update?.let { "Update available: ${it.version}" } ?: "You are on the newest build",
                    icon = Lucide.RefreshCw,
                    value = Updater.currentVersion,
                )
                SettingDivider()
                if (update != null && !downloading) {
                    SettingRow(
                        "Install update",
                        "Downloads the signed APK from this server",
                        icon = Lucide.Download,
                        onClick = { installUpdate() },
                    )
                } else {
                    SettingRow(
                        if (downloading) "Downloading $progress%" else "Check for updates",
                        "Uses the same build the website serves",
                        icon = Lucide.RefreshCw,
                        onClick = { if (!downloading) checkUpdate() },
                    )
                }
                if (downloading) {
                    LinearProgressIndicator(
                        progress = { progress / 100f },
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp),
                        color = design.accent,
                        trackColor = design.hairline,
                    )
                }
                updateError?.let { ErrorLine(it) }
            }
        }

        item { SectionLabel("About") }
        item {
            SettingCard {
                SettingRow("mcmusic Android", "Native client for the mcmusic server", icon = Lucide.Info)
                SettingDivider()
                SettingRow("Server", Prefs.server.removePrefix("https://").removePrefix("http://"), icon = Lucide.Server)
                SettingDivider()
                SettingRow(
                    "Build",
                    "Compose · Media3",
                    icon = Lucide.Library,
                    value = BuildConfig.VERSION_NAME,
                )
            }
        }
    }
}

private fun networkLabel(network: String): String = when (network) {
    "stable" -> "Stable"
    "any" -> "Any connection"
    else -> "Wi-Fi only"
}

/** Reflect settings saved by the web/iOS clients when this screen opens. */
private suspend fun loadStatusLyricsFromServer(): Result<Unit> = withContext(Dispatchers.IO) {
    runCatching {
        val conn = (URL("${Prefs.server}/api/auth/status/lyrics").openConnection()
            as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 10_000
            readTimeout = 15_000
            setRequestProperty("Accept", "application/json")
            Prefs.token?.let { setRequestProperty("Authorization", "Bearer $it") }
        }
        try {
            if (conn.responseCode !in 200..299) {
                error("could not load status lyrics (HTTP ${conn.responseCode})")
            }
            val data = JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
            val effective = data.optJSONObject("effective")
            Prefs.saveStatusLyrics(
                effective?.optBoolean("rotur") ?: data.optBoolean("rotur_lyrics"),
                effective?.optBoolean("discord") ?: data.optBoolean("discord_lyrics"),
            )
        } finally {
            conn.disconnect()
        }
    }
}

/**
 * Keep the server's status toggles in step with the local switches. This
 * endpoint only touches the three lyric keys in settings.data, so saving
 * cannot wipe unrelated preferences (as a full PUT /api/settings would).
 */
private suspend fun saveStatusLyricsOnServer(rotur: Boolean, discord: Boolean): Result<Unit> =
    withContext(Dispatchers.IO) {
        runCatching {
            val body = JSONObject()
                .put("status_lyrics", rotur && discord)
                .put("rotur_lyrics", rotur)
                .put("discord_lyrics", discord)
                .toString()
            val conn = (URL("${Prefs.server}/api/auth/status/lyrics").openConnection()
                as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 10_000
                readTimeout = 15_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Accept", "application/json")
                Prefs.token?.let { setRequestProperty("Authorization", "Bearer $it") }
            }
            try {
                conn.outputStream.use { it.write(body.toByteArray()) }
                if (conn.responseCode !in 200..299) {
                    error("could not save status lyrics (HTTP ${conn.responseCode})")
                }
            } finally {
                conn.disconnect()
            }
        }
    }

/** Picker for the managed offline sources shown in the Auto-download card. */
@Composable
private fun AddSourceDialog(dismiss: () -> Unit, add: (DownloadSource) -> Unit) {
    var playlists by remember { mutableStateOf<List<dev.mcmusic.app.data.Playlist>>(emptyList()) }
    var artists by remember { mutableStateOf<List<dev.mcmusic.app.data.ArtistSummary>>(emptyList()) }
    var albums by remember { mutableStateOf<List<dev.mcmusic.app.data.AlbumSummary>>(emptyList()) }
    LaunchedEffect(Unit) {
        Api.playlists().onSuccess { playlists = it }
        Api.search("").onSuccess {
            artists = it.artists.take(20)
            albums = it.albums.take(20)
        }
    }
    AlertDialog(
        onDismissRequest = dismiss,
        title = { Text("Keep offline") },
        text = {
            Column {
                TextButton(onClick = { add(DownloadSource("likes", "likes", "Liked songs")) }) {
                    Text("Liked songs")
                }
                playlists.forEach { playlist ->
                    TextButton(onClick = {
                        add(DownloadSource("playlist", playlist.id.toString(), playlist.name))
                    }) { Text(playlist.name) }
                }
                artists.forEach { artist ->
                    TextButton(onClick = {
                        add(DownloadSource("artist", artist.artist, artist.artist))
                    }) { Text(artist.artist) }
                }
                albums.forEach { album ->
                    TextButton(onClick = {
                        add(DownloadSource("album", album.album, album.album))
                    }) { Text(album.album) }
                }
            }
        },
        confirmButton = { TextButton(onClick = dismiss) { Text("Done") } },
    )
}
