/** Liked tracks, with a one-click “play all” and per-track unlike.
 *  Rebuilt on native sandUI primitives.
 */
import { useEffect, useState } from "preact/hooks";
import { Download, Heart, ListPlus, Play } from "lucide-preact";
import { API } from "../../common/net/api";
import type { Track } from "../../common/net/types";
import { downloadTrack } from "../../common/downloads";
import { enqueueTrack, playQueue } from "../../common/player";
import { TrackList } from "../../components/TrackList/TrackList";
import { parseArtistUuid } from "../../common/net/api";
import { openContextMenu } from "../../sandui/components";

import "./style.css";

function artistNames(track: Track): string {
    return track.artists.value.map(u => parseArtistUuid(u).name).join(", ");
}

export function LikesPage() {
    const [tracks, setTracks] = useState<Track[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    function load() {
        API.likes()
            .then(r => { setTracks(r); setError(null); })
            .catch(e => { setError(String(e)); setTracks([]); });
    }
    useEffect(load, []);

    async function unlike(uuid: string) {
        try {
            await API.like(uuid);
            setTracks(rows => rows?.filter(t => t.uuid !== uuid) ?? rows);
        } catch { /* keep the row on failure */ }
    }

    function playAll() {
        if (!tracks?.length) return;
        playQueue(tracks.map(t => ({
            id: t.uuid,
            title: t.name.value,
            artist: artistNames(t),
            setUuid: t.set ?? undefined,
            artistUuid: t.artists.value[0],
        })), 0);
    }

    return (
        <main class="content-likes likes-page">
            <div class="container">
                <div class="container likes-head">
                    <Heart size={20} aria-hidden="true" />
                    <h2>Liked songs</h2>
                    {tracks && tracks.length > 0 && (
                        <button type="button" class="button sand-btn sand-btn--primary" onClick={playAll}>
                            <Play size={16} /> Play all
                        </button>
                    )}
                </div>
                {error && <span class="sand-text error">{error}</span>}
                {tracks == null
                    ? <span class="sand-text dim">Loading liked songs…</span>
                    : tracks.length === 0
                        ? <span class="sand-text dim">Songs you like will show up here.</span>
                        : (
                            <TrackList
                                tracks={tracks}
                                showDuration={true}
                                onContextMenu={(track, event) => {
                                    const meta = {
                                        title: track.name.value,
                                        artist: artistNames(track),
                                        setUuid: track.set ?? undefined,
                                        artistUuid: track.artists.value[0],
                                        album: track.album ?? "",
                                        folder: track.folder ?? "",
                                    };
                                    openContextMenu([
                                        { type: "button", label: "Play", icon: <Play size={14} />,
                                          click: () => playQueue(tracks.map(t => ({
                                              id: t.uuid,
                                              title: t.name.value,
                                              artist: artistNames(t),
                                              setUuid: t.set ?? undefined,
                                              artistUuid: t.artists.value[0],
                                          })), tracks.indexOf(track)) },
                                        { type: "button", label: "Add to queue", icon: <ListPlus size={14} />,
                                          click: () => enqueueTrack(String(track.uuid), meta) },
                                        { type: "button", label: "Download", icon: <Download size={14} />,
                                          click: () => void downloadTrack(
                                              String(track.uuid), meta.title, meta.artist, meta.album, meta.folder,
                                          ).catch(() => {}) },
                                        { type: "separator" },
                                        { type: "button", label: "Unlike", icon: <Heart size={14} />,
                                          click: () => unlike(String(track.uuid)) },
                                        { type: "button", label: "Refresh", click: load },
                                    ], event);
                                }}
                            />
                        )}
            </div>
        </main>
    );
}
