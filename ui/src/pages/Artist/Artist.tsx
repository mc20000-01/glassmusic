/** Artist page: hero artwork, albums and every credited track.
 *  Rebuilt on native sandUI primitives.
 */
import type { RoutePropsForPath } from "preact-iso";
import { useEffect, useState } from "preact/hooks";
import type { Artist } from "../../common/net/types";
import { API } from "../../common/net/api";
import { ArtistPfp } from "../../components/Library/Image";
import { SetCard } from "../../components/Library/Card";

import "./style.css";

export function ArtistPage(props: RoutePropsForPath<"/artist/:uuid">) {
    const [artist, setArtist] = useState<Artist | null>(null);

    useEffect(() => {
        API.getArtist(props.uuid)
            .then(r => {
                setArtist(r);
            });
    }, [props.uuid]);

    return (
        <main class="content-artist artist">
            <div class="container">
                {artist == null ? (
                    <span class="sand-text dim">Loading artist…</span>
                ) : (
                    <>
                        <div class="container top">
                            <ArtistPfp artist={artist} size={168} />
                            <div class="container">
                                <h2 class="artist-name" title={artist.name.value}>{artist.name.value}</h2>
                                {artist.bio && <span class="sand-text dim">{artist.bio}</span>}
                            </div>
                        </div>
                        <div class="container">
                            <h3>Discography</h3>
                            {artist.sets.value.length === 0
                                ? <span class="sand-text dim">No albums here yet.</span>
                                : (
                                    <div class="album-grid">
                                        {artist.sets.value.map(s => (
                                            <SetCard key={s.uuid} set={s} />
                                        ))}
                                    </div>
                                )}
                        </div>
                    </>
                )}
            </div>
        </main>
    );
}
