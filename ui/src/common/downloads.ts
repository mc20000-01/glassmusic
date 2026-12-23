/** Offline downloads for the web client.
 *
 * Audio blobs live in CacheStorage so MediaElement Range requests can reuse
 * them; the small index of what the user chose lives in IndexedDB. Downloading
 * a track records its id, keeps the streamed bytes under a stable URL, and
 * points playback at that URL while offline.
 */
import { signal } from "@preact/signals";
import * as idb from "./idb";
import { API } from "./net/api";

const INDEX_KEY = "downloads:index";
const STORE = "session";

export type DownloadEntry = {
    id: string;
    title: string;
    artist: string;
    /** Album/folder from the server's track record; older entries may lack them. */
    album?: string;
    folder?: string;
    at: number;
    bytes: number;
};

/** Grouping choices shown as chips on the Downloads page. */
export type DownloadGrouping = "folder" | "album" | "artist" | "song";

export type DownloadGroup = {
    key: string;
    label: string;
    items: DownloadEntry[];
};

/** Stable, case-insensitive group order independent of download order. */
export function groupDownloads(entries: DownloadEntry[], by: DownloadGrouping): DownloadGroup[] {
    const groups = new Map<string, { label: string; items: DownloadEntry[] }>();
    for (const d of entries) {
        const label = by === "song" ? d.title || "Unknown song"
            : by === "artist" ? d.artist || "Unknown artist"
            : by === "album" ? d.album || d.title || "Unknown album"
            : d.folder || "Unsorted";
        const key = label.toLowerCase();
        const group = groups.get(key);
        if (group) group.items.push(d);
        else groups.set(key, { label, items: [d] });
    }
    return [...groups.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, { label, items }]) => ({
            key,
            label,
            items: items.sort((a, b) => a.title.localeCompare(b.title)),
        }));
}

export const downloads = signal<DownloadEntry[]>([]);
export const downloadBusy = signal<string | null>(null);

export async function loadDownloads() {
    try {
        const v = await idb.get<DownloadEntry[]>(INDEX_KEY, STORE);
        // Entries written before folder/album were tracked only have metadata
        // from the download menu; keep them grouped under sensible fallbacks.
        downloads.value = Array.isArray(v) ? v.map((d) => ({
            ...d,
            album: d.album || "",
            folder: d.folder || "",
        })) : [];
    } catch {
        downloads.value = [];
    }
}

async function persist() {
    await idb.set(INDEX_KEY, downloads.value, STORE);
}

/** Cache URL used for offline audio. The service worker passes Range requests
 *  to its media cache; this key keeps our entries separate from artwork. */
export function offlineUrl(id: string): string {
    return `/api/tracks/${id}/stream`;
}

export async function isCached(id: string): Promise<boolean> {
    if (typeof caches === "undefined") return false;
    const hit = await caches.match(offlineUrl(id)).catch(() => undefined);
    return !!hit;
}

/** Fill the browse cache without adding a track to the Downloads list. Used
 *  when "Keep audio offline" is on: anything you browse stays playable. */
export async function cacheForBrowse(id: string): Promise<void> {
    if (typeof caches === "undefined" || await isCached(id)) return;
    const res = await fetch(API.streamUrl(id), { credentials: "same-origin" });
    if (!res.ok) throw new Error(`cache failed (HTTP ${res.status})`);
    const blob = await res.blob();
    const cache = await caches.open("glassmusic-media-v1");
    await cache.put(offlineUrl(id), new Response(blob, {
        headers: {
            "content-type": res.headers.get("content-type") || "audio/mpeg",
            "accept-ranges": "bytes",
            "content-length": String(blob.size),
        },
    }));
}

export async function downloadTrack(
    id: string,
    title: string,
    artist: string,
    album = "",
    folder = "",
): Promise<void> {
    downloadBusy.value = id;
    try {
        const res = await fetch(API.streamUrl(id), { credentials: "same-origin" });
        if (!res.ok) throw new Error(`download failed (HTTP ${res.status})`);
        const blob = await res.blob();
        if (typeof caches !== "undefined") {
            const cache = await caches.open("glassmusic-media-v1");
            await cache.put(offlineUrl(id), new Response(blob, {
                headers: {
                    "content-type": res.headers.get("content-type") || "audio/mpeg",
                    "accept-ranges": "bytes",
                    "content-length": String(blob.size),
                },
            }));
        }
        const rest = downloads.value.filter(d => d.id !== id);
        downloads.value = [{ id, title, artist, album, folder, at: Date.now(), bytes: blob.size }, ...rest];
        await persist();
    } finally {
        downloadBusy.value = null;
    }
}

export async function removeDownload(id: string): Promise<void> {
    downloads.value = downloads.value.filter(d => d.id !== id);
    await persist();
    if (typeof caches !== "undefined") {
        const cache = await caches.open("glassmusic-media-v1").catch(() => null);
        await cache?.delete(offlineUrl(id)).catch(() => false);
    }
}

export async function clearDownloads(): Promise<void> {
    for (const d of downloads.value) {
        if (typeof caches !== "undefined") {
            const cache = await caches.open("glassmusic-media-v1").catch(() => null);
            await cache?.delete(offlineUrl(d.id)).catch(() => false);
        }
    }
    downloads.value = [];
    await persist();
}

export function downloadStats() {
    const bytes = downloads.value.reduce((n, d) => n + d.bytes, 0);
    return { count: downloads.value.length, bytes };
}

void loadDownloads();
