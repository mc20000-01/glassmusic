/** Offline downloads: audio kept in the service worker's media cache with an
 *  IndexedDB index. Tracks stay playable when the server is unreachable.
 *  Rebuilt on native sandUI primitives.
 */
import { Download, HardDrive, Play, Trash2, WifiOff } from "lucide-preact";
import {
    clearDownloads, downloadBusy, downloadStats, downloads, groupDownloads,
    isCached, removeDownload, type DownloadGrouping,
} from "../../common/downloads";
import { playTrack } from "../../common/player";
import { pendingWrites } from "../../common/net/api";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { useEffect, useState } from "preact/hooks";

import "./style.css";

function humanBytes(n: number): string {
    if (!n) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let v = n, i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
    return `${v.toFixed(i ? 1 : 0)} ${units[i]}`;
}

const GROUPINGS: { name: string; value: DownloadGrouping }[] = [
    { name: "Folder", value: "folder" },
    { name: "Album", value: "album" },
    { name: "Artist", value: "artist" },
    { name: "Song", value: "song" },
];

const GROUPING_COPY: Record<DownloadGrouping, string> = {
    folder: "Grouped by source folder on the server.",
    album: "Grouped by album, with track title as fallback.",
    artist: "Grouped by artist name.",
    song: "Each track listed as its own group.",
};

export function DownloadsPage() {
    const [, force] = useState(0);
    const [pending, setPending] = useState(0);
    const [grouping, setGrouping] = useState<DownloadGrouping>("folder");

    useEffect(() => {
        let cancelled = false;
        // isCached() is async; refresh once so the list reflects real cache hits.
        Promise.all(downloads.value.map(d => isCached(d.id))).then(() => {
            if (!cancelled) force(n => n + 1);
        });
        void pendingWrites().then(n => { if (!cancelled) setPending(n); });
        return () => { cancelled = true; };
    }, []);

    const stats = downloadStats();
    const groups = groupDownloads(downloads.value, grouping);

    return (
        <main class="content-downloads downloads-page">
            <div class="container">
                <div class="container downloads-hero">
                    <div class="container downloads-head">
                        <span class="downloads-head-icon" aria-hidden="true"><Download size={20} /></span>
                        <div class="container downloads-head-copy">
                            <h2>Downloads</h2>
                            <span class="sand-text dim">Audio saved on this device for offline playback.</span>
                        </div>
                        {downloads.value.length > 0 && (
                            <button
                                type="button"
                                class="button sand-btn sand-btn--danger"
                                onClick={() => void clearDownloads()}
                            >
                                <Trash2 size={15} /> Clear all
                            </button>
                        )}
                    </div>

                    <div class="container downloads-stats">
                        <div class="container downloads-stat">
                            <span class="sand-text dim downloads-stat-label">Tracks</span>
                            <span class="sand-text downloads-stat-value">{String(stats.count)}</span>
                        </div>
                        <div class="container downloads-stat">
                            <span class="sand-text dim downloads-stat-label">Storage</span>
                            <span class="sand-text downloads-stat-value">{humanBytes(stats.bytes)}</span>
                        </div>
                        <div class="container downloads-stat">
                            <span class="sand-text dim downloads-stat-label">Groups</span>
                            <span class="sand-text downloads-stat-value">{String(groups.length)}</span>
                        </div>
                    </div>
                </div>

                {pending > 0 && (
                    <div class="container downloads-pending">
                        <WifiOff size={15} aria-hidden="true" />
                        <span class="sand-text">{`${pending} offline change${pending === 1 ? "" : "s"} waiting to sync.`}</span>
                    </div>
                )}

                {downloads.value.length === 0 ? (
                    <EmptyState
                        icon={<HardDrive size={22} />}
                        title="No downloads yet"
                        body="Downloaded tracks appear here and stay playable when the server is unreachable."
                        class="downloads-empty"
                    />
                ) : (
                    <div class="container downloads-body">
                        <div class="container downloads-controls">
                            <div class="container downloads-controls-head">
                                <div class="container downloads-controls-copy">
                                    <h3>Browse by</h3>
                                    <span class="sand-text dim">{GROUPING_COPY[grouping]}</span>
                                </div>
                                <span class="downloads-count-pill">{stats.count} track{stats.count === 1 ? "" : "s"}</span>
                            </div>
                            <div class="container download-group-tabs" role="group" aria-label="Group downloads by">
                                {GROUPINGS.map(g => (
                                    <button
                                        type="button"
                                        key={g.value}
                                        class={grouping === g.value
                                            ? "button sand-btn sand-btn--primary download-tab"
                                            : "button sand-btn sand-btn--secondary download-tab"}
                                        aria-pressed={grouping === g.value}
                                        onClick={() => setGrouping(g.value)}
                                    >
                                        {g.name}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div class="container download-list">
                            {groups.map(group => (
                                <section class="download-group" key={group.key}>
                                    <div class="download-group-head">
                                        <div class="download-group-title-wrap">
                                            <span class="download-group-title">{group.label}</span>
                                            <span class="download-group-count">{group.items.length} track{group.items.length === 1 ? "" : "s"}</span>
                                        </div>
                                    </div>
                                    <div class="download-group-items">
                                        {group.items.map(d => (
                                            <div class="download-row" key={d.id}>
                                                <button
                                                    type="button"
                                                    class="button sand-btn sand-btn--subtle download-play"
                                                    title={`Play ${d.title}`}
                                                    aria-label={`Play ${d.title}`}
                                                    onClick={() => playTrack(d.id, { title: d.title, artist: d.artist })}
                                                >
                                                    <Play size={16} />
                                                </button>
                                                <div class="download-meta">
                                                    <span class="download-title">{d.title}</span>
                                                    <span class="download-sub">
                                                        {grouping === "artist"
                                                            ? `${d.album || d.title} · ${humanBytes(d.bytes)}`
                                                            : `${d.artist} · ${humanBytes(d.bytes)}`}
                                                    </span>
                                                </div>
                                                {downloadBusy.value === d.id && <span class="download-working">Working…</span>}
                                                <button
                                                    type="button"
                                                    class="button sand-btn sand-btn--danger download-remove"
                                                    title="Remove download"
                                                    aria-label={`Remove ${d.title}`}
                                                    onClick={() => void removeDownload(d.id)}
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            ))}
                        </div>
                    </div>
                )}

                <div class="container downloads-note">
                    <WifiOff size={14} aria-hidden="true" />
                    <span class="sand-text dim">Likes and playlist edits made offline are replayed when you reconnect.</span>
                </div>
            </div>
        </main>
    );
}
