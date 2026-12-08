/** Artist grid, one card per normalized artist name.
 *  Rebuilt on native sandUI primitives.
 */
import { useEffect, useState } from "preact/hooks";
import type { Artist } from "../../common/net/types";
import { API } from "../../common/net/api";
import { ArtistCard } from "../../components/Library/Card";

import "./style.css";

export function ArtistsPage() {
    const [artists, setArtists] = useState<Artist[] | null>(null);

    useEffect(() => {
        API.listArtists().then(setArtists).catch(() => setArtists([]));
    }, []);

    return (
        <main class="content-artists artists">
            <div class="container">
                <h2>Artists</h2>
                {artists == null
                    ? <span class="sand-text dim">Loading artists…</span>
                    : artists.length === 0
                        ? <span class="sand-text dim">No artists yet.</span>
                        : (
                            <div class="artist-grid wrap-list">
                                {artists.map(a => (
                                    <ArtistCard key={a.uuid} artist={a} />
                                ))}
                            </div>
                        )}
            </div>
        </main>
    );
}
