/** Offline downloads: audio kept in the service worker's media cache with an
 *  IndexedDB index. Tracks stay playable when the server is unreachable.
 */
import { Button, Container, Content, Header2, Header3, Text, TextIconButton, Tabs } from "flufi-ui/components";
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
        <Content class="downloads-page">
            <Container extra_gap>
                <Container class="downloads-hero">
                    <Container horizontal centered_y class="downloads-head">
                        <span class="downloads-head-icon" aria-hidden="true"><Download size={20} /></span>
                        <Container vertical class="downloads-head-copy">
                            <Header2>Downloads</Header2>
                            <Text dim content="Audio saved on this device for offline playback." />
                        </Container>
                        {downloads.value.length > 0 && (
                            <TextIconButton variant="danger-subtle" onClick={() => void clearDownloads()}>
                                <Trash2 size={15} /> Clear all
                            </TextIconButton>
                        )}
                    </Container>

                    <Container horizontal wrap class="downloads-stats">
                        <Container class="downloads-stat">
                            <Text dim class="downloads-stat-label" content="Tracks" />
                            <Text class="downloads-stat-value" content={String(stats.count)} />
                        </Container>
                        <Container class="downloads-stat">
                            <Text dim class="downloads-stat-label" content="Storage" />
                            <Text class="downloads-stat-value" content={humanBytes(stats.bytes)} />
                        </Container>
                        <Container class="downloads-stat">
                            <Text dim class="downloads-stat-label" content="Groups" />
                            <Text class="downloads-stat-value" content={String(groups.length)} />
                        </Container>
                    </Container>
                </Container>

                {pending > 0 && (
                    <Container horizontal centered_y class="downloads-pending">
                        <WifiOff size={15} />
                        <Text content={`${pending} offline change${pending === 1 ? "" : "s"} waiting to sync.`} />
                    </Container>
                )}

                {downloads.value.length === 0 ? (
                    <EmptyState
                        icon={<HardDrive size={22} />}
                        title="No downloads yet"
                        body="Downloaded tracks appear here and stay playable when the server is unreachable."
                        class="downloads-empty"
                    />
                ) : (
                    <Container vertical class="downloads-body">
                        <Container class="downloads-controls">
                            <Container horizontal centered_y wrap class="downloads-controls-head">
                                <Container vertical class="downloads-controls-copy">
                                    <Header3>Browse by</Header3>
                                    <Text dim content={GROUPING_COPY[grouping]} />
                                </Container>
                                <span class="downloads-count-pill">{stats.count} track{stats.count === 1 ? "" : "s"}</span>
                            </Container>
                            <Container class="download-group-tabs">
                                <Tabs
                                    value={grouping}
                                    tabs={GROUPINGS}
                                    onChange={(v) => setGrouping(v as DownloadGrouping)}
                                />
                            </Container>
                        </Container>

                        <Container vertical class="download-list">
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
                                                <Button
                                                    variant="always-transparent"
                                                    class="download-play"
                                                    title={`Play ${d.title}`}
                                                    onClick={() => playTrack(d.id, { title: d.title, artist: d.artist })}
                                                >
                                                    <Play size={16} />
                                                </Button>
                                                <div class="download-meta">
                                                    <span class="download-title">{d.title}</span>
                                                    <span class="download-sub">
                                                        {grouping === "artist"
                                                            ? `${d.album || d.title} · ${humanBytes(d.bytes)}`
                                                            : `${d.artist} · ${humanBytes(d.bytes)}`}
                                                    </span>
                                                </div>
                                                {downloadBusy.value === d.id && <span class="download-working">Working…</span>}
                                                <TextIconButton
                                                    variant="danger-subtle"
                                                    class="download-remove"
                                                    title="Remove download"
                                                    onClick={() => void removeDownload(d.id)}
                                                >
                                                    <Trash2 size={15} />
                                                </TextIconButton>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            ))}
                        </Container>
                    </Container>
                )}

                <Container horizontal centered_y class="downloads-note">
                    <WifiOff size={14} />
                    <Text dim content="Likes and playlist edits made offline are replayed when you reconnect." />
                </Container>
            </Container>
        </Content>
    );
}
