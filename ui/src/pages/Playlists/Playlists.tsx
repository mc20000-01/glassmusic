/** Playlist grid. The card markup mirrors the library cards in
 *  components/Library/Card.tsx, so playlists look like every other collection.
 *  Rebuilt on native sandUI primitives.
 */
import { useEffect, useState } from "preact/hooks";
import { Plus } from "lucide-preact";
import { API, fallbackCover } from "../../common/net/api";
import { CoverArt } from "../../components/Library/CoverArt";

import "./style.css";

type PlaylistRow = { id: number; name: string; n: number; cover_id: number | null };

export function PlaylistsPage() {
    const [playlists, setPlaylists] = useState<PlaylistRow[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [name, setName] = useState("");

    function load() {
        API.listPlaylists()
            .then(d => setPlaylists(d.playlists ?? []))
            .catch(e => { setError(String(e)); setPlaylists([]); });
    }

    useEffect(load, []);

    async function create() {
        setError(null);
        try {
            await API.createPlaylist(name.trim());
            setName("");
            load();
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }

    return (
        <main class="content-playlists playlists">
            <div class="container">
                <h2>Playlists</h2>
                <div class="container create-row">
                    <label class="container sand-field">
                        <span class="label">New playlist</span>
                        <input
                            class="sand-input"
                            placeholder="Name a new playlist"
                            value={name}
                            onInput={(e) => setName((e.target as HTMLInputElement).value)}
                            onKeyDown={(e) => {
                                if ((e as KeyboardEvent).key === "Enter") create();
                            }}
                        />
                    </label>
                    <button
                        type="button"
                        class="button sand-btn sand-btn--primary"
                        disabled={name.trim() === ""}
                        onClick={create}
                    >
                        <Plus size={18} /> Create
                    </button>
                </div>
                {error && <span class="sand-text error">{error}</span>}

                {playlists == null
                    ? <span class="sand-text dim">Loading playlists…</span>
                    : playlists.length === 0
                        ? <span class="sand-text dim">No playlists yet. Make one for a mood, a drive, or your favorites.</span>
                        : (
                            <div class="playlist-grid">
                                {playlists.map(p => (
                                    <a class="library-card text playlist-card" href={`/playlist/${p.id}`}>
                                        <CoverArt
                                            src={p.cover_id ? API.getTrackCoverUrl(String(p.cover_id)) : fallbackCover(p.name, "album")}
                                            name={p.name}
                                            kind="album"
                                            size={140}
                                        />
                                        <span class="sand-text">{p.name}</span>
                                        <span class="sand-text dim">{`${p.n} track${p.n == 1 ? "" : "s"}`}</span>
                                    </a>
                                ))}
                            </div>
                        )}
            </div>
        </main>
    );
}
