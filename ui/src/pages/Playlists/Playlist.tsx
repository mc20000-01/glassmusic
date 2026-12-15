/** One playlist: rename/delete, its track rows and an inline track search.
 *  Rebuilt on native sandUI primitives.
 */
import { useEffect, useState } from "preact/hooks";
import type { RoutePropsForPath } from "preact-iso";
import { useLocation } from "preact-iso";
import { Pencil, Plus, Search, Trash2, X } from "lucide-preact";
import { API } from "../../common/net/api";
import type { Track } from "../../common/net/types";
import { TrackElem } from "../../components/Track/Track";

import "./style.css";

type Playlist = { id: number; name: string; tracks: Track[] };
type Result = { id: string; title: string; artist: string };

export function PlaylistPage(props: RoutePropsForPath<"/playlist/:id">) {
    const loc = useLocation();
    const id = props.id;
    const [playlist, setPlaylist] = useState<Playlist | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState("");
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<Result[]>([]);

    function load() {
        API.playlistTracks(id)
            .then(p => {
                setPlaylist(p);
                setName(p.name);
            })
            .catch(e => setError(e instanceof Error ? e.message : String(e)));
    }

    useEffect(load, [id]);

    // Track search for "Add songs", debounced like the topbar search.
    useEffect(() => {
        const q = query.trim();
        if (!q) { setResults([]); return; }
        const timer = setTimeout(() => {
            API.search(q, ["track"])
                .then(items => setResults(items
                    .filter((i): i is Extract<typeof i, { type: "track" }> => i.type == "track")
                    .slice(0, 8)
                    .map(i => ({
                        id: i.uuid,
                        title: i.track.name.value,
                        artist: i.artist?.name.value ?? "",
                    }))))
                .catch(() => setResults([]));
        }, 250);
        return () => clearTimeout(timer);
    }, [query]);

    async function act(fn: () => Promise<unknown>) {
        setError(null);
        try {
            await fn();
            load();
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }

    return (
        <main class="content-playlist playlist">
            <div class="container">
                {playlist == null ? (
                    <span class="sand-text dim">Loading playlist…</span>
                ) : (
                    <>
                        <div class="container playlist-head">
                            {editing
                                ? (
                                    <input
                                        class="sand-input playlist-name-input"
                                        value={name}
                                        autoFocus
                                        aria-label="Playlist name"
                                        onInput={(e) => setName((e.target as HTMLInputElement).value)}
                                        onKeyDown={(e) => {
                                            if ((e as KeyboardEvent).key === "Enter" && name.trim() !== "") {
                                                act(async () => {
                                                    await API.renamePlaylist(id, name.trim());
                                                    setEditing(false);
                                                });
                                            }
                                        }}
                                    />
                                )
                                : <h2>{playlist.name}</h2>}
                            {editing ? (
                                <button
                                    type="button"
                                    class="button sand-btn sand-btn--primary"
                                    disabled={name.trim() === ""}
                                    onClick={() => act(async () => {
                                        await API.renamePlaylist(id, name.trim());
                                        setEditing(false);
                                    })}
                                >
                                    Save
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    class="button sand-btn sand-btn--secondary"
                                    title="Rename"
                                    aria-label="Rename playlist"
                                    onClick={() => setEditing(true)}
                                >
                                    <Pencil size={16} />
                                </button>
                            )}
                            <button
                                type="button"
                                class="button sand-btn sand-btn--danger"
                                title="Delete playlist"
                                aria-label="Delete playlist"
                                onClick={() => act(async () => {
                                    await API.deletePlaylist(id);
                                    loc.route("/playlists");
                                })}
                            >
                                <Trash2 size={16} />
                            </button>
                        </div>

                        <span class="sand-text dim">{`${playlist.tracks.length} track${playlist.tracks.length == 1 ? "" : "s"}`}</span>
                        {error && <span class="sand-text error">{error}</span>}

                        {playlist.tracks.length == 0
                            ? <span class="sand-text dim">This playlist is empty. Search below to add some songs.</span>
                            : playlist.tracks.map((t, i) => (
                                <div class="container playlist-row" key={t.uuid}>
                                    <TrackElem track={t} index={i} />
                                    <button
                                        type="button"
                                        class="button sand-btn sand-btn--danger"
                                        title="Remove from playlist"
                                        aria-label="Remove from playlist"
                                        onClick={() => act(() => API.removeFromPlaylist(id, t.uuid))}
                                    >
                                        <X size={14} />
                                    </button>
                                </div>
                            ))}

                        <div class="container add-songs">
                            <h2>Add songs</h2>
                            <label class="container sand-field">
                                <span class="label">Search the library</span>
                                <input
                                    class="sand-input"
                                    placeholder="Search for a song or artist"
                                    value={query}
                                    onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
                                />
                            </label>
                            {results.map(r => (
                                <div class="container playlist-result" key={r.id}>
                                    <Search size={15} aria-hidden="true" />
                                    <span class="sand-text grow">
                                        {`${r.title}${r.artist ? " · " + r.artist : ""}`}
                                    </span>
                                    <button
                                        type="button"
                                        class="button sand-btn sand-btn--secondary"
                                        title="Add"
                                        aria-label={`Add ${r.title}`}
                                        onClick={() => act(async () => {
                                            await API.addToPlaylist(id, r.id);
                                            setQuery("");
                                            setResults([]);
                                        })}
                                    >
                                        <Plus size={16} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>
        </main>
    );
}
