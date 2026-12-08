/** Album page: cover, artist link, play control and the album's track list.
 *  Rebuilt on native sandUI primitives.
 */
import { useEffect, useState } from "preact/hooks";
import type { Artist, Set, Track } from "../../common/net/types";
import { API } from "../../common/net/api";
import type { RoutePropsForPath } from "preact-iso";
import { ArtistPfp, SetCover } from "../../components/Library/Image";
import { titleCase } from "../../common";
import { TrackList } from "../../components/TrackList/TrackList";
import { currentId, enqueueTrack, isPlaying, playQueue, playTrack, startRadio, togglePlay } from "../../common/player";
import { parseArtistUuid, API as NetAPI } from "../../common/net/api";
import { downloadTrack } from "../../common/downloads";
import { TrackInfoDialog } from "../../components/TrackInfo/TrackInfoDialog";
import { openContextMenu } from "../../sandui/components";
import { Download, Heart, Info, ListPlus, Pause, Play, Radio, Shuffle } from "lucide-preact";

import "./style.css";

function trackArtists(track: Track): string {
    return track.artists.value.map(u => parseArtistUuid(u).name).join(", ");
}

function albumArtistName(set: Set): string {
    return set.artistName || parseArtistUuid(set.artist).name;
}

function totalDuration(tracks: Track[]): number {
    return tracks.reduce((sum, t) => sum + (t.duration.value ?? 0), 0);
}

export function SetPage(props: RoutePropsForPath<"/set/:uuid">) {
    const [artist, setArtist] = useState<Artist | null>(null);
    const [set, setSet] = useState<Set | null>(null);
    const [playlists, setPlaylists] = useState<{ id: number; name: string }[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [infoTrack, setInfoTrack] = useState<{ id: string; title: string } | null>(null);

    useEffect(() => {
        let cancelled = false;
        setSet(null);
        setArtist(null);
        setError(null);

        API.getSet(props.uuid)
            .then(async (r) => {
                if (cancelled) return;
                setSet(r);
                if (r.tracks.value.length == 0) {
                    setError("This album is empty or no longer exists.");
                    return;
                }
                const a = await API.getArtist(r.artist).catch(() => null);
                if (!cancelled) setArtist(a);
            })
            .catch(() => {
                if (!cancelled) setError("Could not load this album. Check the connection and try again.");
            });

        API.listPlaylists()
            .then(d => {
                if (cancelled) return;
                setPlaylists((d.playlists ?? []).map((p: { id: number; name: string }) => ({ id: p.id, name: p.name })));
            })
            .catch(() => { /* playlists are optional */ });

        return () => { cancelled = true; };
    }, [props.uuid]);

    if (error) {
        return (
            <main class="content-set set">
                <div class="container set-error">
                    <h1 class="album-title">Album unavailable</h1>
                    <span class="sand-text">{error}</span>
                    <button
                        type="button"
                        class="button sand-btn sand-btn--secondary"
                        onClick={() => window.location.reload()}
                    >
                        Try again
                    </button>
                </div>
            </main>
        );
    }

    return (
        <main class="content-set set">
            <div class="container">
                {set == null ? (
                    <span class="sand-text dim">Loading album…</span>
                ) : (() => {
                    const s = set!;
                    const tracks = s.tracks.value;
                    const first = tracks[0];
                    const playing = first != null
                        && currentId.value === first.uuid
                        && isPlaying.value;
                    const albArtist = albumArtistName(s);
                    const mins = Math.floor(totalDuration(tracks) / 60);
                    const secs = Math.floor(totalDuration(tracks) % 60);
                    const year = first?.year.value ?? null;

                    function openPlaylistMenu(trackUuid: string) {
                        const items = playlists.map(p => ({
                            type: "button" as const,
                            label: p.name,
                            click: () => API.addToPlaylist(p.id, trackUuid),
                        }));
                        if (items.length === 0) {
                            openContextMenu([
                                {
                                    type: "button" as const,
                                    label: "No playlists yet",
                                    icon: <ListPlus size={14} />,
                                    click: () => { window.location.href = "/playlists"; },
                                },
                            ]);
                            return;
                        }
                        openContextMenu(items);
                    }

                    function onRowContextMenu(track: Track, event: MouseEvent) {
                        const name = track.name.value;
                        const artists = trackArtists(track);
                        const meta = {
                            title: name,
                            artist: artists,
                            setUuid: s.uuid,
                            artistUuid: track.artists.value[0] ?? undefined,
                            liked: track.liked,
                            album: track.album ?? "",
                            folder: track.folder ?? "",
                        };
                        openContextMenu([
                            {
                                type: "button" as const,
                                label: "Play track",
                                icon: <Play size={14} />,
                                click: () => playTrack(track.uuid, meta),
                            },
                            {
                                type: "button" as const,
                                label: "Add to queue",
                                icon: <ListPlus size={14} />,
                                click: () => enqueueTrack(track.uuid, meta),
                            },
                            {
                                type: "button" as const,
                                label: "Start radio",
                                icon: <Radio size={14} />,
                                click: () => void startRadio(track.uuid, meta),
                            },
                            {
                                type: "separator" as const,
                            },
                            {
                                type: "button" as const,
                                label: track.liked ? "Unlike" : "Like",
                                icon: <Heart size={14} />,
                                click: () => {
                                    void NetAPI.like(track.uuid).then(() => {
                                        track.liked = !track.liked;
                                    }).catch(() => {});
                                },
                            },
                            {
                                type: "button" as const,
                                label: "Download",
                                icon: <Download size={14} />,
                                click: () => void downloadTrack(
                                    track.uuid, name, artists, meta.album, meta.folder,
                                ).catch(() => {}),
                            },
                            {
                                type: "button" as const,
                                label: "Track info",
                                icon: <Info size={14} />,
                                click: () => setInfoTrack({ id: track.uuid, title: name }),
                            },
                            {
                                type: "separator" as const,
                            },
                            {
                                type: "button" as const,
                                label: "Add to playlist",
                                icon: <ListPlus size={14} />,
                                click: () => openPlaylistMenu(track.uuid),
                            },
                            {
                                type: "separator" as const,
                            },
                            {
                                type: "button" as const,
                                label: "Go to artist",
                                click: () => {
                                    const first = track.artists.value[0];
                                    if (first) window.location.href = `/artist/${first}`;
                                },
                            },
                        ], event);
                    }

                    return (
                        <>
                            <div class="container top">
                                <SetCover set={s} size={180} class="cover" />
                                <div class="container info">
                                    <span class="sand-text dim kind">{titleCase(s.kind.value)}</span>
                                    <h1 class="album-title" title={s.name.value}>{s.name.value}</h1>
                                    <div class="container artist-credit">
                                        <span class="sand-text dim">by</span>
                                        <div class="artist-wrap">
                                            {artist
                                                ? (
                                                    <a
                                                        href={`/artist/${artist.uuid}`}
                                                        class="artist-link"
                                                        title={artist.name.value}
                                                    >
                                                        <ArtistPfp artist={artist} size={28} class="artist-pfp" />
                                                        <span class="artist-name">{artist.name.value}</span>
                                                    </a>
                                                )
                                                : (
                                                    <span class="artist-name">{s.artistName ?? ""}</span>
                                                )}
                                        </div>
                                        {!playing && first && (
                                            <button
                                                type="button"
                                                class="button sand-btn sand-btn--primary play-album"
                                                title="Play album"
                                                onClick={() => {
                                                    const list = tracks.map(t => ({
                                                        id: t.uuid,
                                                        title: t.name.value,
                                                        artist: trackArtists(t),
                                                        setUuid: s.uuid,
                                                        artistUuid: t.artists.value[0] ?? undefined,
                                                    }));
                                                    playQueue(list, 0);
                                                }}
                                            >
                                                <Play size={16} /> Play
                                            </button>
                                        )}
                                        {playing && first && (
                                            <button
                                                type="button"
                                                class="button sand-btn sand-btn--primary play-album"
                                                title="Pause album"
                                                onClick={() => togglePlay()}
                                            >
                                                <Pause size={16} /> Pause
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            class="button sand-btn sand-btn--secondary shuffle-album"
                                            title="Shuffle album"
                                            onClick={() => {
                                                const t = tracks[Math.floor(Math.random() * tracks.length)];
                                                playTrack(t.uuid, {
                                                    title: t.name.value,
                                                    artist: trackArtists(t),
                                                    setUuid: s.uuid,
                                                    artistUuid: t.artists.value[0] ?? undefined,
                                                });
                                            }}
                                        >
                                            <Shuffle size={16} /> Shuffle
                                        </button>
                                        <button
                                            type="button"
                                            class="button sand-btn sand-btn--secondary add-playlist-album"
                                            title="Add album to playlist"
                                            onClick={() => first && openPlaylistMenu(first.uuid)}
                                        >
                                            <ListPlus size={16} /> Add to playlist
                                        </button>
                                    </div>
                                    <div class="container meta">
                                        {year && <span class="sand-text dim">{String(year)}</span>}
                                        {year && <span class="sand-text dim"> · </span>}
                                        <span class="sand-text dim">{`${tracks.length} track${tracks.length == 1 ? "" : "s"}`}</span>
                                        <span class="sand-text dim">{` · ${mins}:${String(secs).padStart(2, "0")}`}</span>
                                    </div>
                                </div>
                            </div>
                            <TrackList
                                tracks={s.tracks}
                                albumArtist={albArtist}
                                showDuration={true}
                                onContextMenu={onRowContextMenu}
                            />
                        </>
                    );
                })()}
            </div>
            {infoTrack && (
                <TrackInfoDialog
                    trackId={infoTrack.id}
                    title={infoTrack.title}
                    onClose={() => setInfoTrack(null)}
                />
            )}
        </main>
    );
}
