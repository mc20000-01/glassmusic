/** Artist grid, one card per artist.
 *  Names are cleaned and de-duplicated on display as well, so a library scanned
 *  by an older server cannot show "@name (https://…)" next to "name".
 *  An A–Z strip filters the grid; letters with no artist are disabled.
 */
import { useEffect, useState } from "preact/hooks";
import { UserRound } from "lucide-preact";
import type { Artist } from "../../common/net/types";
import { API } from "../../common/net/api";
import { artistNameKey, cleanArtistName } from "../../common/artist-name";
import { ArtistCard } from "../../components/Library/Card";
import { EmptyState } from "../../components/EmptyState/EmptyState";

import "./style.css";

const LETTERS = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
const ALL = "All";

function letterOf(name: string): string {
    const first = name.trim().charAt(0).toUpperCase();
    return /[A-Z]/.test(first) ? first : "#";
}

export function ArtistsPage() {
    const [artists, setArtists] = useState<Artist[] | null>(null);
    const [letter, setLetter] = useState(ALL);

    useEffect(() => {
        API.listArtists()
            .then((list) => {
                const seen = new Map<string, Artist>();
                for (const artist of list) {
                    const name = cleanArtistName(artist.name.value);
                    artist.name.value = name;
                    const key = artistNameKey(name);
                    if (!seen.has(key)) seen.set(key, artist);
                }
                setArtists([...seen.values()]);
            })
            .catch(() => setArtists([]));
    }, []);

    const visible = (artists ?? []).filter(a => letter === ALL || letterOf(a.name.value) === letter);

    return (
        <main class="content-artists artists">
            <div class="container">
                <h2>Artists</h2>

                {artists == null ? (
                    <span class="sand-text dim">Loading artists…</span>
                ) : artists.length === 0 ? (
                    <EmptyState
                        icon={<UserRound size={22} />}
                        title="No artists yet"
                        body="Artists appear here once tracks are added to the library."
                    />
                ) : (
                    <>
                        <div class="artist-az" role="group" aria-label="Filter artists by letter">
                            <button
                                type="button"
                                class="az-chip"
                                aria-pressed={letter === ALL}
                                onClick={() => setLetter(ALL)}
                            >
                                {ALL}
                            </button>
                            {LETTERS.map(l => {
                                const has = artists.some(a => letterOf(a.name.value) === l);
                                return (
                                    <button
                                        key={l}
                                        type="button"
                                        class="az-chip"
                                        aria-pressed={letter === l}
                                        disabled={!has}
                                        onClick={() => setLetter(l)}
                                    >
                                        {l}
                                    </button>
                                );
                            })}
                        </div>
                        <div class="artist-grid wrap-list">
                            {visible.map(a => (
                                <ArtistCard key={a.uuid} artist={a} />
                            ))}
                        </div>
                    </>
                )}
            </div>
        </main>
    );
}
