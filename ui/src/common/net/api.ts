import { signal } from "@preact/signals";
import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Option } from "flufi-ui/types";
import type {
    Artist, DiscordStatus, HomePayload, PlaybackResponse, PublicListening, PublicNow, RoturStatus,
    SearchItem, Set as SetEntity, Track, User, VideoInfo, VideoListResponse, VideoState,
} from "./types";
import * as idb from "../idb";

const SERVER_KEY = "glassmusic_server_url";

export function getServerUrl(): string {
    try {
        const v = (localStorage.getItem(SERVER_KEY) || "").trim();
        if (v) return v.replace(/\/+$/, "");
    } catch { /* ignore */ }
    const fromWindow = (globalThis as { __GLASSMUSIC_SERVER_URL__?: string }).__GLASSMUSIC_SERVER_URL__;
    if (typeof fromWindow === "string" && fromWindow.trim()) return fromWindow.trim().replace(/\/+$/, "");
    // In Tauri/file builds there is no same-origin API; default to the hosted server.
    if (typeof location !== "undefined") {
        const proto = location.protocol;
        const host = location.hostname || "";
        const tauriLike = proto === "tauri:" || proto === "asset:" || proto === "app:" || proto === "file:"
            || host === "tauri.localhost" || host.endsWith(".tauri.localhost");
        if (tauriLike || (proto !== "http:" && proto !== "https:")) {
            return "https://glassmusic.sdisk.us";
        }
    }
    return "";
}

export function setServerUrl(url: string) {
    const clean = url.trim().replace(/\/+$/, "");
    try {
        if (clean) localStorage.setItem(SERVER_KEY, clean);
        else localStorage.removeItem(SERVER_KEY);
    } catch { /* ignore */ }
    void registerServerOrigin();
}

/** Authorize the configured server origin in the Tauri shell's runtime ACL. */
export async function registerServerOrigin(): Promise<void> {
    if (!isTauri()) return;
    try {
        await invoke("register_server_origin", { url: getServerUrl() || location.origin });
    } catch { /* browser or older shell: hosted origin is statically allowed */ }
}

/** Resolved on each request so custom server changes do not need a module reload. */
export function apiBase(): string {
    return `${getServerUrl()}/api`;
}

export type ApiJson = Record<string, any>;

function emit(name: string, detail?: unknown) {
    try {
        window.dispatchEvent(new CustomEvent(name, { detail }));
    } catch { /* no window during tests */ }
}

function offline(e: unknown): boolean {
    const message = e instanceof Error ? e.message : String(e);
    return (typeof navigator !== "undefined" && navigator.onLine === false) ||
        e instanceof TypeError ||
        // The service worker answers cacheable GETs with a 503 JSON body while
        // offline; that error must use the same CacheStorage fallback as a
        // genuine network failure.
        message === "offline" || /HTTP 503$/.test(message);
}

function requestCredentials(): RequestCredentials {
    // Custom server URL means cross-origin (Tauri/local app shell); cookies need include.
    return getServerUrl() ? "include" : "same-origin";
}

async function once(path: string, method: string, body?: unknown): Promise<ApiJson> {
    const res = await fetch(`${apiBase()}/${path}`, {
        method,
        credentials: requestCredentials(),
        headers: body === undefined ? undefined : { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `${method} ${path} -> HTTP ${res.status}`);
    return data;
}

async function get(path: string): Promise<ApiJson> {
    try {
        return await once(path, "GET");
    } catch (e) {
        // The service worker caches the same read-only GETs the legacy client
        // used; serve that body when the network is gone instead of an error.
        if (!offline(e) || typeof caches === "undefined") throw e;
        const url = new URL(`${apiBase()}/${path}`, location.origin).toString();
        const hit = await caches.match(url).catch(() => undefined);
        if (hit) {
            emit("mc:cachehit", { path });
            return hit.json();
        }
        emit("mc:offline", { path });
        throw e;
    }
}

/**
 * Only replay-safe writes are queued. Likes are toggles, so every tap is kept;
 * playlist adds/removes and renames converge when replayed. Others fail loudly.
 */
type OutboxEntry = { path: string; method: string; body?: unknown; at: number };
const REPLAYABLE: { method: string; path: RegExp; toggle?: boolean }[] = [
    { method: "POST", path: /^like\/\d+$/, toggle: true },
    { method: "POST", path: /^playlists\/\d+\/tracks$/ },
    { method: "PATCH", path: /^playlists\/\d+$/ },
    { method: "DELETE", path: /^playlists\/\d+$/ },
    { method: "DELETE", path: /^playlists\/\d+\/tracks\/\d+$/ },
];
function replayRule(method: string, path: string) {
    return REPLAYABLE.find(r => r.method === method && r.path.test(path));
}

const OUTBOX_KEY = "outbox";
const OUTBOX_STORE = "session";
async function queued(): Promise<OutboxEntry[]> {
    try {
        const v = await idb.get<OutboxEntry[]>(OUTBOX_KEY, OUTBOX_STORE);
        return Array.isArray(v) ? v : [];
    } catch { return []; }
}
export async function pendingWrites(): Promise<number> {
    return (await queued()).length;
}
async function enqueue(path: string, method: string, body?: unknown) {
    const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    const keepAll = !!replayRule(method, path)?.toggle;
    const items = (await queued()).filter(e =>
        keepAll || !(e.method === method && e.path === path && same(e.body, body)));
    items.push({ path, method, ...(body === undefined ? {} : { body }), at: Date.now() });
    const kept = items.slice(-100);
    await idb.set(OUTBOX_KEY, kept, OUTBOX_STORE);
    emit("mc:queued", { path, method, pending: kept.length });
}

async function send(path: string, method: string, body?: unknown): Promise<ApiJson> {
    try {
        return await once(path, method, body);
    } catch (e) {
        if (!offline(e) || !replayRule(method, path)) throw e;
        await enqueue(path, method, body);
        return { queued: true, offline: true };
    }
}

let flushInFlight: Promise<number> | null = null;
/** Replay queued writes oldest-first; a network error stops the run. */
export function flushOutbox(): Promise<number> {
    if (flushInFlight) return flushInFlight;
    flushInFlight = (async () => {
        if (typeof navigator !== "undefined" && navigator.onLine === false) return 0;
        let list = await queued();
        let sent = 0;
        while (list.length) {
            const item = list[0];
            try {
                await once(item.path, item.method, item.body);
                sent += 1;
            } catch (e) {
                const gone = item.method === "DELETE" && /HTTP (404|410)$/.test(String(e));
                const permanent = /HTTP 4\d\d$/.test(String(e)) && !/HTTP 429$/.test(String(e));
                if (!gone && !permanent) break;
                if (!gone) emit("mc:syncfail", { path: item.path, error: String(e) });
            }
            list = list.slice(1);
            await idb.set(OUTBOX_KEY, list, OUTBOX_STORE);
        }
        if (sent) emit("mc:synced", { count: sent, pending: (await queued()).length });
        return sent;
    })().finally(() => { flushInFlight = null; });
    return flushInFlight;
}

if (typeof window !== "undefined") {
    window.addEventListener("online", () => { void flushOutbox().catch(() => {}); });
    window.addEventListener("load", () => { void flushOutbox().catch(() => {}); });
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") void flushOutbox().catch(() => {});
    });
}

// ---------------------------------------------------------------- ids
// glassmusic keys albums by name and artists by name, so the client's uuids are
// "album:<cover id>:<name>" / "artist:<cover id>:<name>" with the name
// URI-encoded (so a slash in an album name is safe in a path segment).
export function artistUuid(name: string, coverId?: number | null): string {
    return `artist:${coverId ?? ""}:${encodeURIComponent(name || "Unknown Artist")}`;
}

export function parseArtistUuid(uuid: string): { coverId: number | null; name: string } {
    const [, cover, ...rest] = String(uuid).split(":");
    return {
        coverId: cover ? Number(cover) || null : null,
        name: decodeURIComponent(rest.join(":")) || "Unknown Artist",
    };
}

export function albumUuid(album: string, coverId?: number | null): string {
    return `album:${coverId ?? ""}:${encodeURIComponent(album || "Unknown Album")}`;
}

export function parseAlbumUuid(uuid: string): { coverId: number | null; name: string } {
    const [, cover, ...rest] = String(uuid).split(":");
    return {
        coverId: cover ? Number(cover) || null : null,
        name: decodeURIComponent(rest.join(":")) || "Unknown Album",
    };
}

export function coverUrl(id?: number | null): string {
    return id ? `${apiBase()}/tracks/${id}/cover` : "";
}

/** Missing artwork is rendered by `CoverArt` as a flat tonal Lucide tile. */
export function fallbackCover(name: string, kind: "track" | "artist" | "album" = "album"): string {
    return `placeholder:${kind}:${encodeURIComponent((name || "?").trim() || "?")}`;
}

// ---------------------------------------------------------------- json -> model
export function userFromJson(d: ApiJson): User {
    return {
        uuid: String(d.id ?? d.uid ?? ""),
        username: String(d.username ?? ""),
        display_name: d.display_name ?? null,
        email: d.email ?? null,
        is_admin: !!d.is_admin,
        avatar_url: d.avatar_url,
        provider: d.provider,
        rotur_id: d.rotur_id ?? null,
        rotur_linked: d.rotur_linked ?? (d.rotur_id != null),
        playing: null,
    };
}

export function trackFromJson(d: ApiJson, setUuid: string | null): Track {
    const names: string[] = (Array.isArray(d.artists) && d.artists.length
        ? d.artists
        : d.artist ? [d.artist] : []) as string[];
    return {
        uuid: String(d.id),
        name: signal(String(d.title ?? "")),
        artists: signal(names.map((n) => artistUuid(n))),
        set: setUuid,
        duration: signal(Number(d.duration ?? 0) || 0),
        year: signal(d.year ?? null),
        trackNo: signal(Number(d.track_no ?? 0) || 0),
        album: String(d.album ?? ""),
        folder: String(d.folder ?? ""),
        liked: d.liked == null ? undefined : !!d.liked,
    };
}

/** Raw track row for the track-info dialog and the admin explicit flag. */
export async function getTrackInfo(uuid: string): Promise<ApiJson> {
    const t = (await libraryIndex()).get(String(uuid));
    if (!t) throw new Error(`no track ${uuid}`);
    return t;
}

const VIDEO_STATES: VideoState[] = ["ready", "preparing", "missing", "na"];
function videoFromJson(d: ApiJson): VideoInfo {
    const state = String(d.state ?? "missing");
    const rawTrack = d.track_id;
    const trackId = rawTrack == null || rawTrack === "" ? null : Number(rawTrack);
    const info: VideoInfo = {
        yt_id: String(d.yt_id ?? ""),
        state: (VIDEO_STATES.includes(state as VideoState) ? state : "missing") as VideoState,
        mv: String(d.mv ?? ""),
        title: String(d.title ?? ""),
        artist: String(d.artist ?? ""),
        track_id: trackId != null && Number.isFinite(trackId) ? trackId : null,
        last: Number(d.last ?? 0) || 0,
        expires: Number(d.expires ?? 0) || 0,
        bytes: Number(d.bytes ?? 0) || 0,
        url: typeof d.url === "string" && d.url ? d.url : null,
    };
    if (d.reason != null) info.reason = String(d.reason);
    if (d.requested_yt_id != null) info.requested_yt_id = String(d.requested_yt_id);
    return info;
}

function setFromJson(album: string, tracks: ApiJson[], coverId: number | null, artist?: string): SetEntity {
    const artistName = artist || tracks[0]?.artist || "Unknown Artist";
    const uuid = albumUuid(album, coverId);
    return {
        uuid,
        kind: signal("album"),
        name: signal(album),
        release: signal(null),
        genres: signal([]),
        artist: artistUuid(artistName),
        artistName,
        tracks: signal(tracks.map((t) => trackFromJson(t, uuid))),
    };
}

function artistFromJson(name: string, coverId: number | null, tracks: ApiJson[] = []): Artist {
    const byAlbum = new Map<string, ApiJson[]>();
    for (const t of tracks) {
        const album = t.album || "Unknown Album";
        if (!byAlbum.has(album)) byAlbum.set(album, []);
        byAlbum.get(album)!.push(t);
    }
    return {
        uuid: artistUuid(name, coverId),
        name: signal(name),
        bio: signal(""),
        genres: signal([]),
        sets: signal([...byAlbum.entries()].map(([album, list]) =>
            setFromJson(album, list, list[0]?.id ?? null, name))),
    };
}

function artistStub(name: string): Artist {
    return artistFromJson(name || "Unknown Artist", null);
}

// ---------------------------------------------------------------- library cache
let indexPromise: Promise<Map<string, ApiJson>> | null = null;

function libraryIndex(): Promise<Map<string, ApiJson>> {
    if (!indexPromise) {
        indexPromise = get("tracks?limit=2000")
            .then((d) => new Map<string, ApiJson>((d.tracks ?? []).map((t: ApiJson) => [String(t.id), t])))
            .catch((e) => { indexPromise = null; throw e; });
    }
    return indexPromise;
}

export function refreshLibrary() {
    indexPromise = null;
}

// ---------------------------------------------------------------- api
export const API = {
    me: () => get("me"),
    login: (username: string, password: string) =>
        send("login", "POST", { username, password }),
    register: (data: { username: string; password: string; invite?: string; email?: string }) =>
        send("register", "POST", data),
    logout: () => send("logout", "POST"),

    // ---------------------------------------------------- status lyric toggles
    statusLyrics: () => get("auth/status/lyrics"),
    saveStatusLyrics: (body: ApiJson) => send("auth/status/lyrics", "POST", body),

    // ------------------------------------------------- admin YouTube cookies
    youtubeCookiesStatus: (): Promise<{ configured: boolean; bytes: number; updated: number }> =>
        get("admin/youtube/cookies") as Promise<{ configured: boolean; bytes: number; updated: number }>,
    saveYoutubeCookies: (cookies: string) => send("admin/youtube/cookies", "POST", { cookies }),
    deleteYoutubeCookies: () => send("admin/youtube/cookies", "DELETE"),

    // ------------------------------------------------------------- password resets
    requestReset: (email: string) => send("auth/reset/request", "POST", { email }),
    checkReset: (token: string) => send("auth/reset/check", "POST", { token }),
    confirmReset: (token: string, password: string) =>
        send("auth/reset/confirm", "POST", { token, password }),

    async listAlbums(opts: {
        limit?: number, offset?: number, q?: string, sort?: string, minTracks?: number
    } = {}): Promise<{ albums: SetEntity[], total: number }> {
        const params = new URLSearchParams({
            limit: String(opts.limit ?? 60),
            offset: String(opts.offset ?? 0),
            min_tracks: String(opts.minTracks ?? 1),
        });
        if (opts.q) params.set("q", opts.q);
        if (opts.sort) params.set("sort", opts.sort);

        const d = await get(`albums?${params}`);
        // Tracks with no album of their own list under their song name, which
        // would turn the grid into 1,000 one-song "albums". The server keeps
        // those out unless the Singles filter asks for them.
        return {
            total: d.total ?? 0,
            albums: (d.albums ?? []).map((a: ApiJson) =>
                setFromJson(a.album, [], a.cover_id ?? null, a.artist)),
        };
    },

    async listTracks(limit = 50): Promise<Track[]> {
        const d = await get(`tracks?limit=${limit}`);
        return (d.tracks ?? []).map((t: ApiJson) => trackFromJson(t, t.album ? albumUuid(t.album, t.id) : null));
    },

    async listArtists(): Promise<Artist[]> {
        const d = await get("artists");
        return (d.artists ?? []).map((a: ApiJson) => artistFromJson(a.artist, a.cover_id ?? null));
    },

    async getArtist(uuidOrName: string): Promise<Artist> {
        const { name, coverId } = uuidOrName.startsWith("artist:")
            ? parseArtistUuid(uuidOrName)
            : { name: uuidOrName, coverId: null };
        const d = await get(`artist?name=${encodeURIComponent(name)}`);
        return artistFromJson(name, coverId, d.tracks ?? []);
    },

    getArtistPfpUrl(uuid: string): string {
        const { coverId, name } = parseArtistUuid(uuid);
        return coverUrl(coverId) || fallbackCover(name, "artist");
    },

    async getArtistPfp(uuid: string): Promise<Blob> {
        return (await fetch(this.getArtistPfpUrl(uuid), { credentials: "same-origin" })).blob();
    },

    async getSet(uuid: string): Promise<SetEntity> {
        const { name } = parseAlbumUuid(uuid);
        const d = await get(`album?name=${encodeURIComponent(name)}`);
        const tracks: ApiJson[] = d.tracks ?? [];
        return setFromJson(name, tracks, tracks[0]?.id ?? null, tracks[0]?.artist);
    },

    getSetCoverUrl(uuid: string): string {
        const { coverId, name } = parseAlbumUuid(uuid);
        return coverUrl(coverId) || fallbackCover(name, "album");
    },

    async getSetCover(uuid: string): Promise<Blob> {
        return (await fetch(this.getSetCoverUrl(uuid), { credentials: "same-origin" })).blob();
    },

    async getTrack(uuid: string): Promise<Track> {
        const t = (await libraryIndex()).get(String(uuid));
        if (!t) throw new Error(`no track ${uuid}`);
        return trackFromJson(t, t.album ? albumUuid(t.album, t.id) : null);
    },

    streamUrl: (uuid: string) => `${apiBase()}/tracks/${uuid}/stream`,
    getTrackCoverUrl: (uuid: string) => coverUrl(Number(uuid)) || fallbackCover(uuid, "track"),
    lyrics: (uuid: string) => get(`tracks/${uuid}/lyrics`),
    trackSources: (uuid: string): Promise<{ sources: ApiJson[] }> =>
        get(`tracks/${uuid}/sources`) as Promise<{ sources: ApiJson[] }>,
    patchTrack: (uuid: string, patch: { explicit?: boolean | null; yt_id?: string }) =>
        send(`tracks/${uuid}`, "PATCH", patch),

    // ---------------------------------------------------------- music videos
    videos: async (): Promise<VideoListResponse> => {
        const d = await get("videos");
        return {
            videos: Array.isArray(d.videos) ? d.videos.map((v: ApiJson) => videoFromJson(v)) : [],
            ttl: Number(d.ttl ?? 0) || 0,
        };
    },
    video: async (ytId: string, prepare = false): Promise<VideoInfo> => {
        const encoded = encodeURIComponent(ytId);
        return videoFromJson(await get(`videos/${encoded}${prepare ? "?prepare=1" : ""}`));
    },
    prepareVideo: async (ytId: string): Promise<VideoInfo> =>
        videoFromJson(await send(`videos/${encodeURIComponent(ytId)}/prepare`, "POST")),
    videoStreamUrl: (ytId: string): string => {
        const base = getServerUrl();
        const path = `/video-cache/${encodeURIComponent(ytId)}.mp4`;
        return base ? `${base}${path}` : path;
    },

    // ------------------------------------------------------ home / likes / radio
    async home(): Promise<HomePayload> {
        const d = await get("home");
        const sections: HomePayload["sections"] = (d.sections ?? []).map((s: ApiJson) => ({
            title: String(s.title ?? ""),
            tracks: (s.tracks ?? []).map((t: ApiJson) =>
                trackFromJson(t, t.album ? albumUuid(t.album, t.id) : null)),
        }));
        return { sections, albums: d.albums ?? [] };
    },

    async likes(): Promise<Track[]> {
        const d = await get("likes");
        return (d.tracks ?? []).map((t: ApiJson) =>
            trackFromJson(t, t.album ? albumUuid(t.album, t.id) : null));
    },
    like: (uuid: string): Promise<{ liked?: boolean; queued?: boolean }> =>
        send(`like/${uuid}`, "POST"),

    async radio(uuid: string): Promise<Track[]> {
        const d = await get(`radio/${uuid}`);
        return (d.tracks ?? []).map((t: ApiJson) =>
            trackFromJson(t, t.album ? albumUuid(t.album, t.id) : null));
    },

    // ---------------------------------------------------------- public / social
    publicListening: (): Promise<PublicListening> => get("public/listening") as Promise<PublicListening>,
    publicNow: (username: string): Promise<PublicNow> =>
        get(`public/now/${encodeURIComponent(username)}`) as Promise<PublicNow>,

    // --------------------------------------------------------------- playback
    playback: (device?: string): Promise<PlaybackResponse> =>
        get(device ? `playback?device=${encodeURIComponent(device)}` : "playback") as Promise<PlaybackResponse>,
    playbackPush: (body: ApiJson) => send("playback", "POST", body),
    deviceHeartbeat: (body: ApiJson) => send("devices/heartbeat", "POST", body),
    version: () => get("version"),
    ping: () => get("ping"),

    // --------------------------------------------------------------- builds
    builds: () => get("builds"),
    emailBuild: (email: string, kind: string) =>
        send("builds/email", "POST", { email, build: kind }),
    setEmail: (email: string) => send("auth/email", "POST", { email }),

    async getTrackAudio(uuid: string): Promise<Blob> {
        const res = await fetch(API.streamUrl(uuid), { credentials: "same-origin" });
        if (!res.ok) throw new Error(`audio ${uuid} -> HTTP ${res.status}`);
        return res.blob();
    },

    async getTrackCover(uuid: string): Promise<Blob> {
        return (await fetch(this.getTrackCoverUrl(uuid), { credentials: "same-origin" })).blob();
    },

    async search(q: string, filter?: string[]): Promise<SearchItem[]> {
        const d = await get(`search?q=${encodeURIComponent(q)}`);
        const out: SearchItem[] = [];
        const want = (t: string) => !filter || filter.includes(t);
        if (want("artist")) {
            for (const a of d.artists ?? []) {
                out.push({
                    type: "artist",
                    uuid: artistUuid(a.artist, a.cover_id),
                    artist: artistFromJson(a.artist, a.cover_id ?? null),
                });
            }
        }
        if (want("set")) {
            for (const a of d.albums ?? []) {
                out.push({
                    type: "set",
                    uuid: albumUuid(a.album, a.cover_id),
                    set: setFromJson(a.album, [], a.cover_id ?? null, a.artist),
                    artist: artistStub(a.artist),
                });
            }
        }
        if (want("track")) {
            for (const t of d.tracks ?? []) {
                out.push({
                    type: "track",
                    uuid: String(t.id),
                    track: trackFromJson(t, t.album ? albumUuid(t.album, t.id) : null),
                    set: t.album ? setFromJson(t.album, [], t.id, t.artist) : null,
                    artist: artistStub(t.artist),
                });
            }
        }
        return out;
    },

    requestDownload: (url: string) => send("requests", "POST", { url }),
    requests: () => get("requests"),

    // ------------------------------------------------------------ playlists
    listPlaylists: () => get("playlists"),

    async playlistTracks(id: number | string): Promise<{ id: number; name: string; tracks: Track[] }> {
        const d = await get(`playlists/${id}`);
        return {
            id: d.id,
            name: d.name ?? "",
            tracks: (d.tracks ?? []).map((t: ApiJson) =>
                trackFromJson(t, t.album ? albumUuid(t.album, t.id) : null)),
        };
    },

    createPlaylist: (name: string) => send("playlists", "POST", { name }),
    renamePlaylist: (id: number | string, name: string) => send(`playlists/${id}`, "PATCH", { name }),
    deletePlaylist: (id: number | string) => send(`playlists/${id}`, "DELETE"),
    addToPlaylist: (id: number | string, trackId: number | string) =>
        send(`playlists/${id}/tracks`, "POST", { track_id: Number(trackId) }),
    removeFromPlaylist: (id: number | string, trackId: number | string) =>
        send(`playlists/${id}/tracks/${trackId}`, "DELETE"),

    // -------------------------------------------------------------- follows
    follows: () => get("follows"),
    followArtist: (name: string) => send("follows", "POST", { kind: "artist", name }),
    followPlaylist: (playlistId: number | string) =>
        send("follows", "POST", { kind: "playlist", playlist_id: Number(playlistId) }),
    followYoutube: (url: string) => send("follows", "POST", { kind: "playlist", url }),
    unfollow: (id: number | string) => send(`follows/${id}`, "DELETE"),
    followUpdates: (unseen = false) => get(`follows/updates${unseen ? "?unseen=1" : ""}`),
    markFollowUpdatesRead: (ids?: number[]) =>
        send("follows/updates/read", "POST", ids && ids.length ? { ids } : {}),
    requestFollowUpdate: (id: number | string) =>
        send(`follows/updates/${id}/request`, "POST"),

    // ------------------------------------------------------------- settings
    getSettings: () => get("settings"),
    saveSettings: (patch: Record<string, unknown>) => send("settings", "PUT", patch),

    // --------------------------------------------------------------- rewind
    rewind: () => get("rewind"),
    updateRewind: (patch: { enabled?: boolean; timezone?: string }) =>
        send("rewind", "PUT", patch),
    rewindTimezone: (timezone: string) =>
        send("rewind/timezone", "POST", { timezone }),
    rewindDetail: (id: number) => get(`rewind/${id}`),
    rewindShare: (id: number) => send(`rewind/${id}/share`, "POST"),
    rewindUnshare: (id: number) => send(`rewind/${id}/share`, "DELETE"),
    changePassword: (oldPw: string, newPw: string) =>
        send("password", "POST", { old: oldPw, new: newPw }),

    // ---------------------------------------------------------- linked accounts
    roturStatus: async (): Promise<RoturStatus> => (await get("auth/rotur/status")) as RoturStatus,
    roturUnlink: () => send("auth/rotur/unlink", "POST"),
    roturAuthorizeUrl: (next = "/settings") =>
        `${apiBase()}/auth/rotur/authorize?next=${encodeURIComponent(next)}`,
    discordStatus: async (): Promise<DiscordStatus> => (await get("auth/discord/status")) as DiscordStatus,
    discordUnlink: () => send("auth/discord/unlink", "POST"),
    discordAuthorizeUrl: (next = "/settings") =>
        `${apiBase()}/auth/discord/authorize?next=${encodeURIComponent(next)}`,
    presenceConfig: () => get("presence/config"),


    // -------------------------------------------------------- control channels
    channels: (state = false) => get(`channels${state ? "?state=1" : ""}`),
    bindChannel: (body: { platform: string; channel_id: string; mode?: string; guild_id?: string }) =>
        send("channels", "POST", body),
    unbindChannel: (id: number) => send(`channels/${id}`, "DELETE"),
    channelState: (id: number) => get(`channels/${id}/state`),

    // -------------------------------------------------------------- devices
    deviceCode: () => send("devices/code", "POST"),
    devices: () => get("devices"),
    activateDevice: (id: number) => send(`devices/${id}/activate`, "POST"),
    renameDevice: (id: number, name: string) => send(`devices/${id}`, "PATCH", { name }),
    forgetDevice: (id: number) => send(`devices/${id}`, "DELETE"),
    clearDevices: () => send("devices/clear", "POST"),
    cleanupDevices: () => send("devices/cleanup", "POST"),
    deviceTokens: () => get("devices/tokens"),
    revokeDeviceToken: (id: number) => send(`devices/tokens/${id}/revoke`, "POST"),

    // ---------------------------------------------------------------- admin
    adminStats: () => get("admin/stats"),
    adminMetrics: () => get("admin/metrics"),
    adminHistory: (id: number, limit = 100) => get(`admin/history/${id}?limit=${limit}`),
    adminDevices: () => get("admin/devices"),
    adminEnrich: () => get("admin/enrich"),
    startEnrich: (force = false) => send("admin/enrich", "POST", { force }),
    adminLyrics: () => get("admin/lyrics"),
    startLyrics: () => send("admin/lyrics", "POST"),
    adminRooms: () => get("admin/rooms"),
    adminCloseRoom: (code: string) => send(`admin/rooms/${encodeURIComponent(code)}`, "DELETE"),
    adminRequests: () => get("admin/requests"),
    adminRequestLog: (id: number) => get(`admin/requests/${id}/log?tail=20000`),
    adminReqAction: (id: number, action: "approve" | "reject") => send(`requests/${id}/${action}`, "POST"),
    adminReqCancel: (id: number) => send(`admin/requests/${id}/cancel`, "POST"),
    adminReqRetry: (id: number) => send(`admin/requests/${id}/retry`, "POST"),
    adminReqDelete: (id: number) => send(`admin/requests/${id}`, "DELETE"),
    adminUsers: () => get("admin/users"),
    adminSetAdmin: (id: number, isAdmin: boolean) =>
        send(`admin/users/${id}/admin`, "POST", { is_admin: isAdmin }),
    adminDeleteUser: (id: number) => send(`admin/users/${id}`, "DELETE"),
    adminInviteCodes: () => get("admin/invite-codes"),
    adminCreateInvite: (data: { uses?: number; hours?: number; note?: string; for_user?: string }) =>
        send("admin/invite-codes", "POST", data),
    adminRevokeInvite: (id: number) => send(`admin/invite-codes/${id}`, "DELETE"),
    adminScan: () => send("admin/scan", "POST"),

    // The library is server-side; this UI has no upload/delete endpoints.
    uploadTrack: (): Promise<string> => Promise.reject(new Error("uploads are not supported")),
    uploadSet: (): Promise<string> => Promise.reject(new Error("uploads are not supported")),
    uploadArtist: (): Promise<string> => Promise.reject(new Error("uploads are not supported")),
    deleteTrack: (): Promise<void> => Promise.reject(new Error("deletes are not supported")),
    deleteSet: (): Promise<void> => Promise.reject(new Error("deletes are not supported")),
    deleteArtist: (): Promise<void> => Promise.reject(new Error("deletes are not supported")),
};

export type { Option };
