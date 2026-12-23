package dev.glassmusic.app.data

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.core.content.FileProvider
import dev.glassmusic.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

/** The Android entry in the server's build registry. */
data class AppUpdate(
    val version: String,
    val path: String,
    val bytes: Long,
    val note: String,
    /** Listed by the loopback build feed, so its APK streams over that socket. */
    val fromFeed: Boolean = false,
) {
    val url: String get() = Api.url(path)
}

/** Newest Android build in a registry body, or null when this app is current. */
internal fun parseBuilds(json: String, current: String, fromFeed: Boolean): AppUpdate? {
    val builds = JSONObject(json).optJSONArray("builds") ?: return null
    var newest: AppUpdate? = null
    for (i in 0 until builds.length()) {
        val entry = builds.optJSONObject(i) ?: continue
        if (!entry.optString("file", "").endsWith(".apk")) continue
        val version = entry.optString("version")
        val path = entry.optString("url")
        if (version.isBlank() || path.isBlank() || !isNewerVersion(version, current)) continue
        val candidate = AppUpdate(
            version = version,
            path = path,
            bytes = entry.optLong("bytes"),
            note = entry.optString("note"),
            fromFeed = fromFeed,
        )
        if (newest == null || isNewerVersion(candidate.version, newest.version)) newest = candidate
    }
    return newest
}


/**
 * Numeric parts of a dotted version, or null when [version] is not one.
 *
 * Each segment only counts by its leading digits, so a suffix such as
 * "4.3.4-beta" still parses, while an architecture name ("x86_64", which the
 * server sends when a filename carries no release number) is rejected instead
 * of being read as the number 8664.
 */
internal fun versionParts(version: String?): List<Int>? {
    val text = (version ?: "").trim()
    if (text.isEmpty()) return null
    return text.split('.').map { segment ->
        segment.takeWhile { it.isDigit() }.toIntOrNull() ?: return null
    }
}

/**
 * True when [remote] names a strictly newer build than [current].
 *
 * A missing or unparsable version (the server sends `null` for artifacts whose
 * name carries no release number, such as the stable AppImage) never counts as
 * an update, so a client can never be talked into a downgrade loop.
 */
internal fun isNewerVersion(remote: String?, current: String): Boolean {
    val there = versionParts(remote) ?: return false
    val here = versionParts(current) ?: return false
    for (i in 0 until maxOf(here.size, there.size)) {
        val a = there.getOrElse(i) { 0 }
        val b = here.getOrElse(i) { 0 }
        if (a != b) return a > b
    }
    return false
}

/**
 * How long ago the update check ran, rounded down to a readable unit.
 */
internal fun checkedAgo(lastCheckedAt: Long, now: Long): String {
    val seconds = (now - lastCheckedAt).coerceAtLeast(0L) / 1000L
    return when {
        seconds < 60L -> "just now"
        seconds < 3600L -> "${seconds / 60L} min ago"
        seconds < 86_400L -> "${seconds / 3600L} h ago"
        else -> "${seconds / 86_400L} d ago"
    }
}

/**
 * Summary shown in the Settings update row for the current check state.
 */
internal fun updateSummary(
    checking: Boolean,
    availableVersion: String?,
    error: String?,
    lastCheckedAt: Long,
    now: Long,
): String {
    if (checking) return "checking the server…"
    if (!error.isNullOrBlank()) return "Could not check for updates — tap to retry"
    if (!availableVersion.isNullOrBlank()) return "Update available: $availableVersion"
    if (lastCheckedAt <= 0L) return "Tap to check for updates"
    return "You are on the newest build · checked ${checkedAgo(lastCheckedAt, now)}"
}

/**
 * In-app updates use the same registry the website downloads from, so the APK
 * offered here is byte-for-byte the one on the GitHub `latest` release. The
 * file is downloaded to the app's cache and handed to the system installer
 * through a FileProvider; the existing signing key makes it an update, not a
 * conflicting install.
 */
object Updater {
    private const val TAG = "glassmusic-updater"
    val currentVersion: String get() = BuildConfig.VERSION_NAME

    suspend fun check(): Result<AppUpdate?> {
        // A server on this machine also serves the build feed, which lists the
        // registry and streams the APK over one socket. A remote server has no
        // feed, so it keeps using the HTTP registry.
        val result = withContext(Dispatchers.IO) {
            val feed = UpdateFeed.url(Prefs.server)
            if (feed != null) {
                val viaFeed = UpdateFeed.list(feed)
                if (viaFeed.isSuccess) return@withContext viaFeed
                Log.d(TAG, "build feed unavailable; trying /api/builds")
            }
            runCatching {
                val conn = CheckedHttp.open(
                    Api.url("/api/builds"), headers = mapOf("Accept" to "application/json"),
                )
                val text = try {
                    conn.inputStream.bufferedReader().use { it.readText() }
                } finally {
                    conn.disconnect()
                }
                parseBuilds(text, currentVersion, fromFeed = false)
            }
        }
        result.onSuccess { found ->
            if (found == null) Log.i(TAG, "update check: $currentVersion is up to date")
            else Log.i(TAG, "update check: ${found.version} is available")
        }.onFailure { error ->
            Log.w(TAG, "update check failed: ${error.message ?: error.javaClass.simpleName}")
        }
        return result
    }

    suspend fun download(
        context: Context,
        update: AppUpdate,
        onProgress: (Int) -> Unit,
    ): Result<File> = withContext(Dispatchers.IO) {
        if (update.fromFeed) {
            return@withContext UpdateFeed.download(context, update, onProgress)
        }
        runCatching {
            val dir = File(context.cacheDir, "updates").apply { mkdirs() }
            val file = File(dir, "glassmusic-${update.version}.apk")
            val conn = CheckedHttp.open(
                update.url, connectTimeout = 15_000, readTimeout = 60_000,
                headers = mapOf("Accept" to "application/vnd.android.package-archive"),
            )
            val total = try {
                val length = conn.contentLength
                conn.inputStream.use { input ->
                    FileOutputStream(file).use { out ->
                        val buffer = ByteArray(64 * 1024)
                        var done = 0L
                        while (true) {
                            val read = input.read(buffer)
                            if (read < 0) break
                            out.write(buffer, 0, read)
                            done += read
                            if (length > 0) {
                                val percent = (done * 100 / length).toInt().coerceIn(0, 100)
                                withContext(Dispatchers.Main) { onProgress(percent) }
                            }
                        }
                    }
                }
                length
            } finally {
                conn.disconnect()
            }
            if (total > 0 && file.length() != total.toLong()) {
                file.delete()
                error("download was incomplete — try again")
            }
            file
        }
    }

    /** Whether Android will let this app hand an APK to the installer. */
    fun canInstall(context: Context): Boolean =
        context.packageManager.canRequestPackageInstalls()

    /** The per-app screen where the "install unknown apps" switch lives. */
    fun installSettingsIntent(context: Context): Intent =
        Intent(
            android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${context.packageName}"),
        )

    @Suppress("DEPRECATION")
    fun install(context: Context, file: File) {
        val uri: Uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val intent = Intent(Intent.ACTION_INSTALL_PACKAGE).apply {
            data = uri
            flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK
            putExtra(Intent.EXTRA_NOT_UNKNOWN_SOURCE, true)
        }
        context.startActivity(intent)
    }
}
