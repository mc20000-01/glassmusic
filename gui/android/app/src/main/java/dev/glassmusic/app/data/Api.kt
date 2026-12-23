package dev.glassmusic.app.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.CookieHandler
import java.net.CookieManager
import java.net.CookiePolicy
import java.net.CookieStore
import java.net.HttpCookie
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL

/** Public guide linked from Settings and the sign-in screen. */
const val SELFHOST_GUIDE_URL =
    "https://github.com/mc20000-01/glassmusic/blob/main/docs/selfhost.md"

data class Track(
    val id: Int,
    val title: String,
    val artist: String,
    val album: String,
    val duration: Double,
    /** Library-relative source folder from the server; used by Downloads grouping. */
    val folder: String = "",
    val explicit: Boolean = false,
    val liked: Boolean = false,
    /** YouTube id, when this track came from a video; used by the Videos pane. */
    val ytId: String? = null,
)

/** Lyrics text plus the server's source label (for example LRCLIB or stored). */
data class Lyrics(val text: String, val source: String = "")

data class Listener(
    val username: String,
    val listening: Boolean,
    val position: Double,
    val track: Track?,
    val coverUrl: String,
    val profileUrl: String,
    val updated: Long = 0,
)

data class Me(
    val id: Int,
    val username: String,
    val isAdmin: Boolean,
    val email: String? = null,
    val roturLinked: Boolean = false,
)

data class Playlist(
    val id: Int,
    val name: String,
    val count: Int,
    val coverId: Int?,
)

data class AlbumSummary(
    val album: String,
    val artist: String,
    val count: Int,
    val coverId: Int?,
)

data class ArtistSummary(
    val artist: String,
    val count: Int,
    val albums: Int,
    val coverId: Int?,
)

data class HomeSection(val title: String, val tracks: List<Track>)

data class HomeFeed(val sections: List<HomeSection>, val albums: List<AlbumSummary>)

data class SearchResults(
    val tracks: List<Track>,
    val albums: List<AlbumSummary>,
    val artists: List<ArtistSummary>,
)

data class AdminStats(
    val users: Int,
    val admins: Int,
    val tracks: Int,
    val albums: Int,
    val playlists: Int,
    val plays: Int,
    val pending: Int,
    val approved: Int,
    val running: Int,
    val failed: Int,
    val done: Int,
    val queue: Int,
    val rooms: Int,
    val musicBytes: Long,
    val diskFree: Long,
    val diskTotal: Long,
    val uptime: Long,
)

data class YoutubeCookiesStatus(
    val configured: Boolean,
    val bytes: Long,
    val updated: Long,
)

data class AdminUser(
    val id: Int,
    val username: String,
    val email: String?,
    val isAdmin: Boolean,
    val created: Long,
    val plays: Int,
    val likes: Int,
    val playlists: Int,
    val requests: Int,
)

data class InviteCode(
    val id: Int,
    val code: String,
    val uses: Int,
    val maxUses: Int,
    val expires: Long,
    val note: String,
    val forUser: String,
    val active: Boolean,
    val createdByName: String,
    val usedBy: List<String>,
)

data class DownloadRequest(
    val id: Int,
    val url: String,
    val status: String,
    val username: String,
    val running: Boolean,
    val elapsed: Long,
    val log: String,
)

/** One published recap from the Rewind feature. */
data class RewindSnapshot(
    val id: Int,
    val kind: String,
    val label: String,
    val periodKey: String,
    val generatedAt: Long,
    val timezone: String,
    val plays: Int,
    val minutes: Int,
    val tracks: Int,
    val artists: Int,
    val likes: Int,
    val personaTitle: String,
    val personaBlurb: String,
    val shared: Boolean,
    val shareUrl: String,
)

data class RewindFeed(
    val enabled: Boolean,
    val timezone: String,
    val snapshots: List<RewindSnapshot>,
)

data class RewindTrack(
    val id: Int,
    val title: String,
    val artist: String,
    val plays: Int,
    val minutes: Double,
)

data class RewindArtist(
    val name: String,
    val plays: Int,
    val tracks: Int,
    val minutes: Double,
)

/** Full recap used by the detail sheet. */
data class RewindDetail(
    val label: String,
    val personaTitle: String,
    val personaBlurb: String,
    val plays: Int,
    val minutes: Int,
    val completionRate: Double,
    val topTracks: List<RewindTrack>,
    val topArtists: List<RewindArtist>,
    val newArtists: List<String>,
    val shareUrl: String,
)

/** A followed artist or playlist, with its unread update count. */
data class Follow(
    val id: Int,
    val kind: String,
    val target: String,
    val unseen: Int,
    val lastChecked: Long,
    val lastError: String,
)

/** One new item found by a follow check. */
data class FollowUpdate(
    val id: Int,
    val followId: Int,
    val kind: String,
    val follow: String,
    val title: String,
    val artist: String,
    val url: String,
    val trackId: Int?,
    val seen: Boolean,
    val found: Long,
)

data class FollowUpdates(val updates: List<FollowUpdate>, val unseen: Int)

/** Linked-account state shown in Settings for Rotur. */
data class LinkStatus(
    val linked: Boolean,
    val configured: Boolean,
    val username: String? = null,
    val sessionValid: Boolean = false,
    val reason: String = "",
    val missing: List<String> = emptyList(),
)

/** A locally cached video. `state` is ready, preparing or missing. */
data class VideoInfo(
    val ytId: String,
    val state: String,
    val title: String,
    val artist: String,
    val trackId: Int?,
    val expires: Long,
    val bytes: Long,
    val url: String?,
)

/**
 * The whole HTTP side of the client. The native app signs in with a long-lived
 * device token, which every request sends as `Authorization: Bearer`. Cookies
 * are still kept for web links, but they are never the app's credential.
 */
object Api {
    private lateinit var cookies: PersistentCookieStore
    private lateinit var appContext: Context

    val server: String get() = Prefs.server

    /** Resolve a server path and apply the cleartext policy in one place. */
    fun url(path: String): String = CleartextPolicy.check(server + path)

    /** Check an absolute URL supplied by the server (covers, profile links). */
    fun checkedUrl(url: String): String = CleartextPolicy.check(url)

    /** Rejected links are skipped rather than crashing a tap on user data. */
    fun externalUrl(url: String): String? = runCatching { checkedUrl(url) }.getOrNull()

    /** Stable identity used for both device pairing and playback heartbeats. */
    val deviceHash: String
        get() = "android-" + android.provider.Settings.Secure.getString(
            appContext.contentResolver,
            android.provider.Settings.Secure.ANDROID_ID,
        )

    val deviceName: String get() = android.os.Build.MODEL ?: "Android"

    fun init(context: Context) {
        if (::cookies.isInitialized) return
        appContext = context.applicationContext
        cookies = PersistentCookieStore(appContext)
        CookieHandler.setDefault(CookieManager(cookies, CookiePolicy.ACCEPT_ALL))
    }

    fun clearCookies() {
        if (::cookies.isInitialized) cookies.clear()
    }

    suspend fun listening(): Result<List<Listener>> = call {
        val body = get("/api/public/listening")
        val users = JSONObject(body).optJSONArray("users") ?: return@call emptyList()
        buildList {
            for (i in 0 until users.length()) {
                val u = users.optJSONObject(i) ?: continue
                add(listenerOf(u))
            }
        }
    }

    suspend fun now(username: String): Result<Listener?> = call {
        JSONObject(get("/api/public/now/${enc(username)}")).let { listenerOf(it) }
    }

    /**
     * Sign in with the password and keep the returned device token. Every later
     * request sends it as `Authorization: Bearer`, so nothing depends on a
     * cookie jar surviving the trip.
     */
    suspend fun login(username: String, password: String): Result<Me> = call {
        // Never let a stale browser-style session decide who just signed in.
        // The native token is the credential; verification must use it alone.
        cookies.clear()
        val body = JSONObject()
            .put("username", username)
            .put("password", password)
            .put("device", deviceName)
            .put("device_hash", deviceHash)
            .toString()
        val json = JSONObject(post("/api/auth/app/login", body))
        val token = json.optString("token")
        if (token.isBlank()) throw ApiException(500, "the server did not return a sign-in token")
        val previous = Prefs.token
        Prefs.saveToken(token)
        cookies.clear()
        // The token only counts once the server accepts it as this account.
        val verified = runCatching { meOf(JSONObject(get("/api/me"))) }.getOrNull()
        if (verified == null || verified.id <= 0) {
            Prefs.saveToken(previous)
            throw ApiException(401, "Signed in, but the server did not accept the new token.")
        }
        Prefs.saveUsername(verified.username)
        verified
    }

    suspend fun logout() {
        // Close presence while the token still resolves the user, then revoke it.
        runCatching { post("/api/logout", "{}") }
        runCatching { post("/api/auth/app/logout", "{}") }
        cookies.clear()
        Prefs.saveToken(null)
        Prefs.saveUsername(null)
    }

    /** Verify and store a device token handed back by the Rotur browser flow. */
    suspend fun adoptToken(value: String): Result<Me> = call {
        val previous = Prefs.token
        cookies.clear()
        Prefs.saveToken(value)
        val verified = runCatching { meOf(JSONObject(get("/api/me"))) }.getOrNull()
        if (verified == null || verified.id <= 0) {
            Prefs.saveToken(previous)
            throw ApiException(401, "Rotur sign-in was not accepted by the server.")
        }
        Prefs.saveUsername(verified.username)
        verified
    }

    suspend fun changePassword(old: String, new: String): Result<Unit> = call {
        val body = JSONObject().put("old", old).put("new", new).toString()
        request("/api/password", "POST", body)
        Unit
    }

    suspend fun setEmail(email: String): Result<Me> = call {
        val body = JSONObject().put("email", email).toString()
        meOf(JSONObject(post("/api/auth/email", body)))
    }

    suspend fun me(): Result<Me> = call { meOf(JSONObject(get("/api/me"))) }

    // ---------------------------------------------------------------- linked accounts
    suspend fun linkStatus(provider: String): Result<LinkStatus> = call {
        linkStatusOf(JSONObject(get("/api/auth/$provider/status")))
    }

    /** One-use browser ticket: the redirect cannot carry a bearer header. */
    suspend fun linkTicket(provider: String): Result<String> = call {
        val code = JSONObject(request("/api/auth/$provider/link-ticket", "POST", null))
            .optString("code")
        if (code.isBlank()) throw ApiException(500, "the server did not issue a link ticket")
        code
    }

    fun linkAuthorizeUrl(provider: String, ticket: String): String =
        url("/api/auth/$provider/authorize?link=${enc(ticket)}")

    suspend fun unlink(provider: String): Result<Unit> = call {
        request("/api/auth/$provider/unlink", "POST", null)
        Unit
    }

    // ---------------------------------------------------------------- cached videos
    suspend fun videos(): Result<List<VideoInfo>> = call {
        val arr = JSONObject(get("/api/videos")).optJSONArray("videos")
        buildList {
            if (arr != null) {
                for (i in 0 until arr.length()) arr.optJSONObject(i)?.let { add(videoOf(it)) }
            }
        }
    }

    suspend fun video(ytId: String, prepare: Boolean = false): Result<VideoInfo> = call {
        val suffix = if (prepare) "?prepare=1" else ""
        videoOf(JSONObject(get("/api/videos/${enc(ytId)}$suffix")))
    }

    fun videoUrl(ytId: String): String = url("/video-cache/${enc(ytId)}.mp4")

    /** Personalised feed: made-for-you sections plus recently added albums. */
    suspend fun home(): Result<HomeFeed> = call {
        val json = JSONObject(get("/api/home"))
        val sections = buildList {
            val arr = json.optJSONArray("sections")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val section = arr.optJSONObject(i) ?: continue
                    val tracks = tracksOf(section.optJSONArray("tracks"))
                    if (tracks.isNotEmpty()) add(HomeSection(section.optString("title"), tracks))
                }
            }
        }
        HomeFeed(sections, albumsOf(json.optJSONArray("albums")))
    }

    /** The same grouped search the website uses: tracks, albums and artists. */
    suspend fun search(query: String): Result<SearchResults> = call {
        val json = JSONObject(get("/api/search?q=${enc(query)}"))
        SearchResults(
            tracks = tracksOf(json.optJSONArray("tracks")),
            albums = albumsOf(json.optJSONArray("albums")),
            artists = artistsOf(json.optJSONArray("artists")),
        )
    }

    suspend fun albumTracks(name: String): Result<List<Track>> = call {
        tracksOf(JSONObject(get("/api/album?name=${enc(name)}")).optJSONArray("tracks"))
    }

    suspend fun artistTracks(name: String): Result<List<Track>> = call {
        tracksOf(JSONObject(get("/api/artist?name=${enc(name)}")).optJSONArray("tracks"))
    }

    suspend fun toggleLike(id: Int): Result<Boolean> = call {
        JSONObject(post("/api/like/$id", "{}")).optBoolean("liked")
    }

    /** The signed-in account's liked tracks, newest first. */
    suspend fun likes(): Result<List<Track>> = call {
        tracksOf(JSONObject(get("/api/likes")).optJSONArray("tracks"))
    }

    /** Stored or synced lyrics, fetched and cached by the server on first use. */
    suspend fun lyrics(trackId: Int): Result<Lyrics> = call {
        val json = JSONObject(get("/api/tracks/$trackId/lyrics"))
        Lyrics(json.optString("lyrics"), json.optString("source"))
    }

    /** Similar tracks from `/api/radio/<id>`; used to refill a finished queue. */
    suspend fun radio(trackId: Int): Result<List<Track>> = call {
        tracksOf(JSONObject(get("/api/radio/$trackId")).optJSONArray("tracks"))
    }

    /** Publish (or clear, when [playing] is false) the account's listening activity. */
    suspend fun pushActivity(
        sink: String,
        trackId: Int?,
        positionMs: Long,
        playing: Boolean,
    ): Result<Unit> = call {
        request(
            "/api/auth/$sink/activity",
            "POST",
            JSONObject()
                .put("track_id", trackId)
                .put("position", positionMs / 1000.0)
                .put("playing", playing)
                .toString(),
        )
        Unit
    }

    /**
     * Verify a token handed back by the Rotur browser flow without throwing away
     * the cookie jar or the currently saved token on a transient network error.
     */
    suspend fun verifyToken(value: String): Result<Me> = call {
        val previous = Prefs.token
        Prefs.saveToken(value)
        val verified = runCatching { meOf(JSONObject(get("/api/me"))) }
        verified.fold(
            onSuccess = { me ->
                if (me.id <= 0) {
                    Prefs.saveToken(previous)
                    throw ApiException(401, "Rotur sign-in was not accepted by the server.")
                }
                me
            },
            onFailure = { failure ->
                Prefs.saveToken(previous)
                throw failure
            },
        )
    }

    // --- playback presence ------------------------------------------------

    /** Count one play so the server's Faves and admin stats stay honest. */
    suspend fun recordPlay(trackId: Int, completed: Boolean = false): Result<Unit> = call {
        request(
            "/api/plays",
            "POST",
            JSONObject().put("track_id", trackId).put("completed", completed)
                .put("client", "android").toString(),
        )
        Unit
    }

    /** Always-on listening events: skips, completions and seeks. */
    suspend fun recordMetric(
        trackId: Int,
        event: String,
        positionMs: Long = 0L,
        durationMs: Long = 0L,
    ): Result<Unit> = call {
        val payload = JSONObject()
            .put("track_id", trackId)
            .put("event", event)
            .put("position", positionMs / 1000.0)
            .put("duration", durationMs / 1000.0)
            .put("client", "android")
        request("/api/metrics", "POST", JSONObject().put("events", JSONArray().put(payload)).toString())
        Unit
    }

    /** Keep this phone visible in Devices and public listening views. */
    suspend fun heartbeat(trackId: Int?, positionMs: Long, paused: Boolean): Result<Unit> = call {
        request(
            "/api/devices/heartbeat",
            "POST",
            JSONObject()
                .put("device_hash", deviceHash)
                .put("name", deviceName)
                .put("track_id", trackId)
                .put("position", positionMs / 1000.0)
                .put("paused", paused)
                .toString(),
        )
        Unit
    }

    /** Publish the queue and transport state for bots, rooms and other devices. */
    suspend fun pushPlayback(
        trackId: Int?,
        positionMs: Long,
        durationMs: Long,
        playing: Boolean,
        queue: List<Int>,
    ): Result<Unit> = call {
        val ids = JSONArray()
        queue.take(200).forEach(ids::put)
        request(
            "/api/playback",
            "POST",
            JSONObject()
                .put("track_id", trackId)
                .put("position", positionMs / 1000.0)
                .put("duration", durationMs / 1000.0)
                .put("playing", playing)
                .put("queue", ids)
                .put("device", deviceHash)
                .toString(),
        )
        Unit
    }

    // --- admin ------------------------------------------------------------

    suspend fun adminStats(): Result<AdminStats> = call {
        val j = JSONObject(get("/api/admin/stats"))
        val req = j.optJSONObject("requests")
        fun count(key: String) = req?.optInt(key) ?: 0
        AdminStats(
            users = j.optInt("users"),
            admins = j.optInt("admins"),
            tracks = j.optInt("tracks"),
            albums = j.optInt("albums"),
            playlists = j.optInt("playlists"),
            plays = j.optInt("plays"),
            pending = count("pending"),
            approved = count("approved"),
            running = count("running"),
            failed = count("failed"),
            done = count("done"),
            queue = j.optInt("queue"),
            rooms = j.optInt("rooms"),
            musicBytes = j.optLong("music_bytes"),
            diskFree = j.optLong("disk_free"),
            diskTotal = j.optLong("disk_total"),
            uptime = j.optLong("uptime"),
        )
    }

    suspend fun adminUsers(): Result<List<AdminUser>> = call {
        val arr = JSONObject(get("/api/admin/users")).optJSONArray("users") ?: return@call emptyList()
        buildList {
            for (i in 0 until arr.length()) {
                val u = arr.optJSONObject(i) ?: continue
                add(
                    AdminUser(
                        id = u.optInt("id"),
                        username = u.optString("username"),
                        email = u.optString("email").takeIf { it.isNotBlank() },
                        isAdmin = u.optBoolean("is_admin"),
                        created = u.optLong("created"),
                        plays = u.optInt("plays"),
                        likes = u.optInt("likes"),
                        playlists = u.optInt("playlists"),
                        requests = u.optInt("requests"),
                    ),
                )
            }
        }
    }

    suspend fun adminSetRole(id: Int, admin: Boolean): Result<Unit> = call {
        request("/api/admin/users/$id/admin", "POST", JSONObject().put("is_admin", admin).toString())
        Unit
    }

    suspend fun adminDeleteUser(id: Int): Result<Unit> = call {
        request("/api/admin/users/$id", "DELETE", null)
        Unit
    }

    suspend fun adminInvites(): Result<List<InviteCode>> = call {
        val arr = JSONObject(get("/api/admin/invite-codes")).optJSONArray("codes") ?: return@call emptyList()
        buildList {
            for (i in 0 until arr.length()) {
                val c = arr.optJSONObject(i) ?: continue
                val used = buildList {
                    val ub = c.optJSONArray("used_by")
                    if (ub != null) for (x in 0 until ub.length()) {
                        ub.optJSONObject(x)?.optString("username")?.takeIf { it.isNotBlank() }?.let(::add)
                    }
                }
                add(
                    InviteCode(
                        id = c.optInt("id"),
                        code = c.optString("code"),
                        uses = c.optInt("uses"),
                        maxUses = c.optInt("max_uses", 1),
                        expires = c.optLong("expires"),
                        note = c.optString("note"),
                        forUser = c.optString("for_user"),
                        active = c.optBoolean("active", true),
                        createdByName = c.optString("created_by_name"),
                        usedBy = used,
                    ),
                )
            }
        }
    }

    suspend fun adminCreateInvite(uses: Int, hours: Int, note: String): Result<String> = call {
        val body = JSONObject().put("uses", uses).put("hours", hours).put("note", note).toString()
        JSONObject(post("/api/admin/invite-codes", body)).optString("code")
    }

    suspend fun adminRevokeInvite(id: Int): Result<Unit> = call {
        request("/api/admin/invite-codes/$id", "DELETE", null)
        Unit
    }

    suspend fun adminScan(): Result<Pair<Int, Int>> = call {
        val j = JSONObject(post("/api/admin/scan", "{}"))
        j.optInt("tracks") to j.optInt("albums")
    }

    /** Status of the server-side YouTube cookie jar for the downloader. */
    suspend fun adminYoutubeCookiesStatus(): Result<YoutubeCookiesStatus> = call {
        val j = JSONObject(get("/api/admin/youtube/cookies"))
        YoutubeCookiesStatus(
            configured = j.optBoolean("configured"),
            bytes = j.optLong("bytes"),
            updated = j.optLong("updated"),
        )
    }

    /** Upload Netscape cookies.txt text; the server never echoes it back. */
    suspend fun adminSaveYoutubeCookies(cookies: String): Result<Long> = call {
        val body = JSONObject().put("cookies", cookies).toString()
        JSONObject(post("/api/admin/youtube/cookies", body)).optLong("bytes")
    }

    suspend fun adminDeleteYoutubeCookies(): Result<Unit> = call {
        request("/api/admin/youtube/cookies", "DELETE", null)
        Unit
    }

    /** The signed-in user's recent download/import requests. */
    suspend fun myRequests(): Result<List<DownloadRequest>> = call {
        val arr = JSONObject(get("/api/requests")).optJSONArray("requests")
            ?: return@call emptyList()
        buildList {
            for (i in 0 until arr.length()) {
                val r = arr.optJSONObject(i) ?: continue
                add(
                    DownloadRequest(
                        id = r.optInt("id"),
                        url = r.optString("url"),
                        status = r.optString("status"),
                        username = r.optString("username"),
                        running = r.optBoolean("running"),
                        elapsed = r.optLong("elapsed"),
                        log = r.optString("log"),
                    ),
                )
            }
        }
    }

    /**
     * Ask the server to add music. It accepts YouTube links and direct https
     * MP3/audio/ZIP links; admins start immediately, others queue for approval.
     */
    suspend fun requestDownload(url: String): Result<String> = call {
        val body = JSONObject().put("url", url).toString()
        JSONObject(post("/api/requests", body)).optString("status", "pending")
    }

    suspend fun adminRequests(): Result<List<DownloadRequest>> = call {
        val arr = JSONObject(get("/api/admin/requests")).optJSONArray("requests") ?: return@call emptyList()
        buildList {
            for (i in 0 until arr.length()) {
                val r = arr.optJSONObject(i) ?: continue
                add(
                    DownloadRequest(
                        id = r.optInt("id"),
                        url = r.optString("url"),
                        status = r.optString("status"),
                        username = r.optString("username"),
                        running = r.optBoolean("running"),
                        elapsed = r.optLong("elapsed"),
                        log = r.optString("log"),
                    ),
                )
            }
        }
    }

    /** approve/reject live on the user endpoint; cancel/retry/delete are admin-only. */
    suspend fun adminRequestAction(id: Int, action: String): Result<Unit> = call {
        when (action) {
            "approve", "reject" -> post("/api/requests/$id/$action", "{}")
            "delete" -> request("/api/admin/requests/$id", "DELETE", null)
            else -> post("/api/admin/requests/$id/$action", "{}")
        }
        Unit
    }

    suspend fun tracks(query: String = "", limit: Int = 200): Result<List<Track>> = call {
        val q = if (query.isBlank()) "" else "&q=${enc(query)}"
        val arr = JSONObject(get("/api/tracks?limit=$limit$q")).optJSONArray("tracks")
            ?: return@call emptyList()
        buildList {
            for (i in 0 until arr.length()) {
                val t = arr.optJSONObject(i) ?: continue
                add(trackOf(t))
            }
        }
    }

    suspend fun playlists(): Result<List<Playlist>> = call {
        val arr = JSONObject(get("/api/playlists")).optJSONArray("playlists")
            ?: return@call emptyList()
        buildList {
            for (i in 0 until arr.length()) {
                val p = arr.optJSONObject(i) ?: continue
                add(
                    Playlist(
                        id = p.optInt("id"),
                        name = p.optString("name"),
                        count = p.optInt("n"),
                        coverId = p.optInt("cover_id").takeIf { !p.isNull("cover_id") && it > 0 },
                    ),
                )
            }
        }
    }

    suspend fun playlist(id: Int): Result<Pair<String, List<Track>>> = call {
        val json = JSONObject(get("/api/playlists/$id"))
        val tracks = buildList {
            val arr = json.optJSONArray("tracks")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val t = arr.optJSONObject(i) ?: continue
                    add(trackOf(t))
                }
            }
        }
        json.optString("name") to tracks
    }

    suspend fun createPlaylist(name: String): Result<Int> = call {
        val body = JSONObject().put("name", name).toString()
        JSONObject(post("/api/playlists", body)).optInt("id")
    }

    suspend fun renamePlaylist(id: Int, name: String): Result<Unit> = call {
        request("/api/playlists/$id", "PATCH", JSONObject().put("name", name).toString())
        Unit
    }

    suspend fun deletePlaylist(id: Int): Result<Unit> = call {
        request("/api/playlists/$id", "DELETE", null)
        Unit
    }

    suspend fun addToPlaylist(playlistId: Int, trackId: Int): Result<Unit> = call {
        request("/api/playlists/$playlistId/tracks", "POST", JSONObject().put("track_id", trackId).toString())
        Unit
    }

    suspend fun removeFromPlaylist(playlistId: Int, trackId: Int): Result<Unit> = call {
        request("/api/playlists/$playlistId/tracks/$trackId", "DELETE", null)
        Unit
    }

    /** Opt-in recaps plus the snapshots the server has already published. */
    suspend fun rewind(): Result<RewindFeed> = call {
        rewindFeedOf(JSONObject(get("/api/rewind")))
    }

    suspend fun setRewindEnabled(enabled: Boolean): Result<RewindFeed> = call {
        val body = JSONObject().put("enabled", enabled)
        // Only report a real IANA zone; server-side validation rejects the
        // "GMT+02:00" style ids some devices return.
        java.util.TimeZone.getDefault().id
            .takeIf { it.contains("/") }
            ?.let { body.put("timezone", it) }
        rewindFeedOf(JSONObject(request("/api/rewind", "PUT", body.toString())))
    }

    suspend fun rewindDetail(id: Int): Result<RewindDetail> = call {
        val json = JSONObject(get("/api/rewind/$id"))
        val data = json.optJSONObject("data") ?: JSONObject()
        val totals = data.optJSONObject("totals") ?: JSONObject()
        val persona = data.optJSONObject("persona") ?: JSONObject()
        RewindDetail(
            label = data.optString("label"),
            personaTitle = persona.optString("title"),
            personaBlurb = persona.optString("blurb"),
            plays = totals.optInt("plays"),
            minutes = totals.optInt("minutes"),
            completionRate = totals.optDouble("completion_rate", 0.0),
            topTracks = buildList {
                val arr = data.optJSONArray("top_tracks")
                if (arr != null) for (i in 0 until arr.length()) {
                    val t = arr.optJSONObject(i) ?: continue
                    add(RewindTrack(
                        id = t.optInt("id"),
                        title = t.optString("title"),
                        artist = t.optString("artist"),
                        plays = t.optInt("plays"),
                        minutes = t.optDouble("minutes", 0.0),
                    ))
                }
            },
            topArtists = buildList {
                val arr = data.optJSONArray("top_artists")
                if (arr != null) for (i in 0 until arr.length()) {
                    val a = arr.optJSONObject(i) ?: continue
                    add(RewindArtist(
                        name = a.optString("name"),
                        plays = a.optInt("plays"),
                        tracks = a.optInt("tracks"),
                        minutes = a.optDouble("minutes", 0.0),
                    ))
                }
            },
            newArtists = buildList {
                val arr = data.optJSONArray("new_artists")
                if (arr != null) for (i in 0 until arr.length()) {
                    arr.optString(i).takeIf { it.isNotBlank() }?.let { add(it) }
                }
            },
            shareUrl = json.optString("share_url"),
        )
    }

    /** Turn the public share page on or off; returns the new URL. */
    suspend fun shareRewind(id: Int, share: Boolean): Result<String> = call {
        val body = if (share) post("/api/rewind/$id/share", "{}")
        else request("/api/rewind/$id/share", "DELETE", null)
        JSONObject(body).optString("share_url")
    }

    suspend fun follows(): Result<List<Follow>> = call {
        val arr = JSONObject(get("/api/follows")).optJSONArray("follows")
            ?: return@call emptyList()
        buildList {
            for (i in 0 until arr.length()) arr.optJSONObject(i)?.let { add(followOf(it)) }
        }
    }

    suspend fun followArtist(name: String): Result<Follow> = call {
        val body = JSONObject().put("kind", "artist").put("name", name).toString()
        followOf(JSONObject(post("/api/follows", body)).getJSONObject("follow"))
    }

    suspend fun followPlaylist(id: Int): Result<Follow> = call {
        val body = JSONObject().put("kind", "playlist").put("playlist_id", id).toString()
        followOf(JSONObject(post("/api/follows", body)).getJSONObject("follow"))
    }

    suspend fun followPlaylistUrl(url: String): Result<Follow> = call {
        val body = JSONObject().put("kind", "playlist").put("url", url).toString()
        followOf(JSONObject(post("/api/follows", body)).getJSONObject("follow"))
    }

    suspend fun unfollow(id: Int): Result<Unit> = call {
        request("/api/follows/$id", "DELETE", null)
        Unit
    }

    /** Queue one new item from a followed channel/playlist as a download. */
    suspend fun requestFollowUpdate(id: Int): Result<String> = call {
        JSONObject(post("/api/follows/updates/$id/request", "{}"))
            .optString("status", "pending")
    }

    suspend fun followUpdates(unseenOnly: Boolean = false): Result<FollowUpdates> = call {
        val json = JSONObject(get("/api/follows/updates?limit=100" +
            if (unseenOnly) "&unseen=1" else ""))
        val arr = json.optJSONArray("updates")
        FollowUpdates(
            updates = buildList {
                if (arr != null) for (i in 0 until arr.length()) {
                    val u = arr.optJSONObject(i) ?: continue
                    add(FollowUpdate(
                        id = u.optInt("id"),
                        followId = u.optInt("follow_id"),
                        kind = u.optString("kind"),
                        follow = u.optString("follow"),
                        title = u.optString("title"),
                        artist = u.optString("artist"),
                        url = u.optString("url"),
                        trackId = u.optInt("track_id").takeIf { it > 0 },
                        seen = u.optBoolean("seen"),
                        found = u.optLong("found"),
                    ))
                }
            },
            unseen = json.optInt("unseen"),
        )
    }

    suspend fun markFollowUpdatesRead(): Result<Int> = call {
        JSONObject(post("/api/follows/updates/read", "{}"))
            .optInt("marked")
    }

    /** Where ExoPlayer reads audio; the token travels with the request. */
    fun streamUrl(id: Int): String = url("/api/tracks/$id/stream")

    /** Headers every authenticated media/image request needs. */
    fun authHeaders(): Map<String, String> =
        Prefs.token?.let { mapOf("Authorization" to "Bearer $it") } ?: emptyMap()

    /** Admin only; the server answers 403 for everyone else. */
    suspend fun deleteTrack(id: Int): Result<Unit> = call {
        request("/api/tracks/$id", "DELETE", null)
        Unit
    }

    suspend fun cover(url: String): ByteArray? = withContext(Dispatchers.IO) {
        if (url.isBlank()) return@withContext null
        val target = checkedUrl(url)
        runCatching {
            val conn = URL(target).openConnection() as HttpURLConnection
            // No automatic redirect: the URL was policy-checked, and the OS now
            // permits cleartext globally. A redirect must fail, not bypass it.
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 8000
            conn.readTimeout = 12000
            conn.setRequestProperty("Accept", "image/*")
            authHeaders().forEach { (name, value) -> conn.setRequestProperty(name, value) }
            conn.inputStream.use { it.readBytes() }
        }.getOrNull()
    }

    // --- plumbing ---------------------------------------------------------

    private fun listenerOf(u: JSONObject): Listener {
        val track = u.optJSONObject("track")?.let(::trackOf)
        val user = u.optJSONObject("user")
        return Listener(
            username = user?.optString("username").orEmpty().ifEmpty { u.optString("username") },
            listening = u.optBoolean("listening"),
            position = u.optDouble("position", 0.0),
            track = track,
            coverUrl = u.optString("cover_url"),
            profileUrl = u.optString("profile_url"),
            updated = u.optLong("updated"),
        )
    }

    private fun trackOf(t: JSONObject) = Track(
        id = t.optInt("id"),
        title = t.optString("title").ifEmpty { "Unknown track" },
        artist = t.optString("artist"),
        album = t.optString("album"),
        duration = t.optDouble("duration", 0.0),
        folder = t.optString("folder"),
        explicit = t.optBoolean("explicit"),
        liked = t.optBoolean("liked"),
        ytId = t.optString("yt_id").takeIf { it.isNotBlank() },
    )

    private fun tracksOf(arr: JSONArray?): List<Track> {
        if (arr == null) return emptyList()
        return buildList {
            for (i in 0 until arr.length()) arr.optJSONObject(i)?.let { add(trackOf(it)) }
        }
    }

    private fun albumsOf(arr: JSONArray?): List<AlbumSummary> {
        if (arr == null) return emptyList()
        return buildList {
            for (i in 0 until arr.length()) {
                val a = arr.optJSONObject(i) ?: continue
                add(
                    AlbumSummary(
                        album = a.optString("album"),
                        artist = a.optString("artist"),
                        count = a.optInt("n"),
                        coverId = a.optInt("cover_id").takeIf { it > 0 },
                    ),
                )
            }
        }
    }

    private fun artistsOf(arr: JSONArray?): List<ArtistSummary> {
        if (arr == null) return emptyList()
        return buildList {
            for (i in 0 until arr.length()) {
                val a = arr.optJSONObject(i) ?: continue
                add(
                    ArtistSummary(
                        artist = a.optString("artist"),
                        count = a.optInt("n"),
                        albums = a.optInt("albums"),
                        coverId = a.optInt("cover_id").takeIf { it > 0 },
                    ),
                )
            }
        }
    }

    private fun linkStatusOf(j: JSONObject): LinkStatus {
        val missing = j.optJSONArray("missing")
        return LinkStatus(
            linked = j.optBoolean("linked"),
            configured = j.optBoolean("configured"),
            username = j.optString("rotur_username")
                .takeIf { it.isNotBlank() },
            sessionValid = j.optBoolean("session_valid"),
            reason = j.optJSONObject("activity")?.optString("reason").orEmpty(),
            missing = buildList {
                if (missing != null) {
                    for (i in 0 until missing.length()) missing.optString(i).takeIf { it.isNotBlank() }
                        ?.let { add(it) }
                }
            },
        )
    }

    private fun videoOf(j: JSONObject) = VideoInfo(
        ytId = j.optString("yt_id"),
        state = j.optString("state", "missing"),
        title = j.optString("title"),
        artist = j.optString("artist"),
        trackId = j.optInt("track_id").takeIf { it > 0 },
        expires = j.optLong("expires"),
        bytes = j.optLong("bytes"),
        url = j.optString("url").takeIf { it.isNotBlank() },
    )

    private fun rewindFeedOf(j: JSONObject): RewindFeed = RewindFeed(
        enabled = j.optBoolean("enabled"),
        timezone = j.optString("timezone"),
        snapshots = buildList {
            val arr = j.optJSONArray("snapshots")
            if (arr != null) for (i in 0 until arr.length()) {
                val s = arr.optJSONObject(i) ?: continue
                val totals = s.optJSONObject("totals") ?: JSONObject()
                val persona = s.optJSONObject("persona") ?: JSONObject()
                add(RewindSnapshot(
                    id = s.optInt("id"),
                    kind = s.optString("kind"),
                    label = s.optString("label"),
                    periodKey = s.optString("period_key"),
                    generatedAt = (s.optDouble("generated_at", 0.0) * 1000).toLong(),
                    timezone = s.optString("timezone"),
                    plays = totals.optInt("plays"),
                    minutes = totals.optInt("minutes"),
                    tracks = totals.optInt("tracks"),
                    artists = totals.optInt("artists"),
                    likes = totals.optInt("likes"),
                    personaTitle = persona.optString("title"),
                    personaBlurb = persona.optString("blurb"),
                    shared = s.optBoolean("shared"),
                    shareUrl = s.optString("share_url"),
                ))
            }
        },
    )

    private fun followOf(j: JSONObject) = Follow(
        id = j.optInt("id"),
        kind = j.optString("kind"),
        target = j.optString("target"),
        unseen = j.optInt("unseen"),
        lastChecked = (j.optDouble("last_checked", 0.0) * 1000).toLong(),
        lastError = j.optString("last_error"),
    )

    private fun meOf(j: JSONObject) = Me(
        id = j.optInt("id"),
        username = j.optString("username"),
        isAdmin = j.optBoolean("is_admin"),
        email = j.optString("email").takeIf { it.isNotBlank() },
        roturLinked = j.optBoolean("rotur_linked"),
    )

    private suspend fun <T> call(block: suspend () -> T): Result<T> =
        withContext(Dispatchers.IO) { runCatching { block() } }

    private fun get(path: String): String = request(path, "GET", null)

    private fun post(path: String, body: String): String = request(path, "POST", body)

    private fun request(path: String, method: String, body: String?): String {
        val target = url(path)
        val conn = (URL(target).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            // See cover(): never follow a redirect that was not policy-checked.
            instanceFollowRedirects = false
            connectTimeout = 10_000
            readTimeout = 15_000
            setRequestProperty("Accept", "application/json")
            Prefs.token?.let { setRequestProperty("Authorization", "Bearer $it") }
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
            }
        }
        try {
            if (body != null) conn.outputStream.use { it.write(body.toByteArray()) }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) throw ApiException(code, errorMessage(text, code))
            return text
        } finally {
            conn.disconnect()
        }
    }

    private fun errorMessage(text: String, code: Int): String =
        runCatching { JSONObject(text).optString("error") }.getOrNull()
            ?.takeIf { it.isNotBlank() }
            ?: when (code) {
                401 -> "not signed in"
                404 -> "not found"
                else -> "server error $code"
            }

    private fun enc(s: String) = java.net.URLEncoder.encode(s, "UTF-8")
}

class ApiException(val code: Int, override val message: String) : Exception(message)

/**
 * Session cookies that survive a restart, so the app does not sign out on every
 * cold start. The whole cookie is stored, not just `name=value`: a restored
 * cookie has to keep its domain and path, or the next request never gets it and
 * the session looks lost right after signing in.
 */
private class PersistentCookieStore(context: Context) : CookieStore {
    private val sp = context.getSharedPreferences("cookies", Context.MODE_PRIVATE)
    private val lock = Any()
    private val jar = mutableListOf<HttpCookie>()

    init {
        // Older builds stored only "name=value", losing domain and path. Drop
        // that format once instead of restoring a half-broken session.
        if (sp.getInt(VERSION_KEY, 0) != VERSION) {
            sp.edit().clear().putInt(VERSION_KEY, VERSION).apply()
        } else {
            sp.all.values.forEach { raw ->
                if (raw is String) runCatching { decode(raw) }.getOrNull()?.let { jar.add(it) }
            }
        }
    }

    override fun add(uri: URI, cookie: HttpCookie) {
        synchronized(lock) {
            if (cookie.domain == null) cookie.domain = uri.host
            if (cookie.path.isNullOrEmpty()) cookie.path = "/"
            jar.removeAll { it.name == cookie.name && it.domain == cookie.domain && it.path == cookie.path }
            jar.add(cookie)
            sp.edit().putString(key(cookie), encode(cookie)).apply()
        }
    }

    override fun get(uri: URI): List<HttpCookie> = synchronized(lock) {
        val host = uri.host.orEmpty().lowercase()
        val path = uri.path.orEmpty().ifEmpty { "/" }
        val https = uri.scheme.equals("https", ignoreCase = true)
        jar.filter { c ->
            val domain = c.domain?.lowercase()
            val domainOk = domain == null || host == domain || host.endsWith(".$domain")
            val cookiePath = c.path.orEmpty().ifEmpty { "/" }
            val pathOk = path == cookiePath || path.startsWith(cookiePath.trimEnd('/') + "/")
            domainOk && pathOk && (https || !c.secure) && c.maxAge != 0L
        }
    }

    override fun getCookies(): List<HttpCookie> = synchronized(lock) { jar.toList() }

    override fun getURIs(): List<URI> = synchronized(lock) {
        jar.mapNotNull { it.domain }.distinct()
            .mapNotNull { d -> runCatching { URI("https://${d.trimStart('.')}") }.getOrNull() }
    }

    override fun remove(uri: URI, cookie: HttpCookie): Boolean = synchronized(lock) {
        sp.edit().remove(key(cookie)).apply()
        jar.removeAll { it.name == cookie.name && it.domain == cookie.domain && it.path == cookie.path }
        true
    }

    override fun removeAll(): Boolean = synchronized(lock) {
        jar.clear()
        sp.edit().clear().putInt(VERSION_KEY, VERSION).apply()
        true
    }

    fun clear() = synchronized(lock) {
        jar.clear()
        sp.edit().clear().putInt(VERSION_KEY, VERSION).apply()
    }

    private fun key(c: HttpCookie) = "${c.domain}|${c.path}|${c.name}"

    private fun encode(c: HttpCookie): String = JSONObject()
        .put("name", c.name)
        .put("value", c.value)
        .put("domain", c.domain.orEmpty())
        .put("path", c.path.orEmpty())
        .put("secure", c.secure)
        .put("httpOnly", c.isHttpOnly)
        .put("maxAge", c.maxAge)
        .toString()

    private fun decode(raw: String): HttpCookie {
        val o = JSONObject(raw)
        return HttpCookie(o.getString("name"), o.getString("value")).apply {
            o.optString("domain").takeIf { it.isNotBlank() }?.let { domain = it }
            o.optString("path").takeIf { it.isNotBlank() }?.let { path = it }
            secure = o.optBoolean("secure")
            isHttpOnly = o.optBoolean("httpOnly")
            maxAge = o.optLong("maxAge", -1L)
        }
    }

    private companion object {
        const val VERSION_KEY = "store_version"
        const val VERSION = 2
    }
}
