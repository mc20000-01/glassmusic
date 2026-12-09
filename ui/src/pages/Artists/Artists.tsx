/** Artist grid, one card per artist.
 *  Names are cleaned and de-duplicated on display as well, so a library scanned
 *  by an older server cannot show "@name (https://…)" next to "name".
 */
import { useEffect, useState } from "preact/hooks";
import { User } from "lucide-preact";
import type { Artist } from "../../common/net/types";
import { API } from "../../common/net/api";
import { artistNameKey, cleanArtistName } from "../../common/artist-name";
import { ArtistCard } from "../../components/Library/Card";
import { EmptyState } from "../../components/EmptyState/EmptyState";

import "./style.css";

export function ArtistsPage() {
    const [artists, setArtists] = useState<Artist[] | null>(null);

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

    return (
        <main class="content-artists artists">
            <div class="container">
                <h2>Artists</h2>
                {artists == null ? (
                    <span class="sand-text dim">Loading artists…</span>
                ) : artists.length === 0 ? (
                    <EmptyState
                        icon={<User size={22} />}
                        title="No artists yet"
                        body="Artists appear here once tracks are added to the library."
                    />
                ) : (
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
