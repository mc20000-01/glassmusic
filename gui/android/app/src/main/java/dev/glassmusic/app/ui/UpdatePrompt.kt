package dev.glassmusic.app.ui

import androidx.compose.material3.AlertDialog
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
import androidx.compose.ui.platform.LocalContext
import dev.glassmusic.app.data.AppUpdate
import dev.glassmusic.app.data.Prefs
import dev.glassmusic.app.data.Updater
import kotlinx.coroutines.launch

/**
 * Launch-time update check.
 *
 * The app updates itself from the server it already talks to: the APK offered
 * here is the one `/api/builds` serves, signed with the same key, so tapping
 * Install replaces the running copy and keeps the library, downloads and
 * sign-in. "Later" remembers that build so the prompt does not reopen until a
 * newer one appears. Settings keeps the manual check for anyone who wants it.
 */
@Composable
fun UpdatePrompt() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var update by remember { mutableStateOf<AppUpdate?>(null) }
    var downloading by remember { mutableStateOf(false) }
    var progress by remember { mutableIntStateOf(0) }
    var error by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        Updater.check().onSuccess { found ->
            if (found != null && found.version != Prefs.updateSkippedVersion) update = found
        }
    }

    val found = update ?: return

    fun startInstall() {
        error = null
        // Android 8+ gates APK installs behind a per-app switch. Without it the
        // system installer would just dismiss, so send the user to the switch.
        if (!Updater.canInstall(context)) {
            runCatching { context.startActivity(Updater.installSettingsIntent(context)) }
            error = "Allow glassmusic to install unknown apps, then tap Install again."
            return
        }
        if (downloading) return
        downloading = true
        progress = 0
        scope.launch {
            Updater.download(context, found) { progress = it }.fold(
                onSuccess = { file ->
                    downloading = false
                    Prefs.saveUpdateSkippedVersion(null)
                    runCatching { Updater.install(context, file) }
                        .onFailure { error = it.message ?: "Could not open the installer." }
                },
                onFailure = {
                    downloading = false
                    error = it.message ?: "Download failed — try again."
                },
            )
        }
    }

    AlertDialog(
        onDismissRequest = {
            if (!downloading) {
                Prefs.saveUpdateSkippedVersion(found.version)
                update = null
            }
        },
        title = { Text("Update available: ${found.version}") },
        text = {
            Text(
                buildString {
                    append(found.note.ifBlank { "A newer glassmusic build is on this server." })
                    if (downloading) append("\n\nDownloading… $progress%")
                    append("\n\nYour library, downloads and sign-in stay as they are.")
                    error?.let { append("\n\n$it") }
                },
            )
        },
        confirmButton = {
            TextButton(onClick = ::startInstall, enabled = !downloading) {
                Text(if (downloading) "Downloading $progress%" else "Install")
            }
        },
        dismissButton = {
            TextButton(
                onClick = {
                    Prefs.saveUpdateSkippedVersion(found.version)
                    update = null
                },
                enabled = !downloading,
            ) { Text("Later") }
        },
    )
}
