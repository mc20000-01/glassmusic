/** Home: a bold, flat greeting, real personalised shelves, then the library.
 *  Rebuilt on native sandUI primitives.
 */
import { useEffect, useState } from "preact/hooks";
import { ArrowDownUp, Disc3, ListFilter, Play, Sparkles } from "lucide-preact";
import { BlobAccent } from "../../components/Playful/BlobAccent";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { SetCard } from "../../components/Library/Card";
import { TrackList } from "../../components/TrackList/TrackList";
import { API, parseArtistUuid } from "../../common/net/api";
import type { HomeSection, Set, Track } from "../../common/net/types";
import { playQueue } from "../../common/player";

import "./style.css";

const PAGE = 60;

const SORTS = [
    { value: "name", label: "A–Z" },
    { value: "artist", label: "Artist" },
    { value: "recent", label: "Recently added" },
];

function artistNames(set: Set): string {
    const names: string[] = [];
    for (const track of set.tracks.value) {
        for (const uuid of track.artists.value) {
            const name = parseArtistUuid(uuid).name;
            if (!names.includes(name)) names.push(name);
        }
    }
    return names.join(", ") || set.artistName || "";
}

function queueFor(section: HomeSection) {
    return section.tracks.map(t => ({
        id: t.uuid,
        title: t.name.value,
        artist: t.artists.value.map(u => parseArtistUuid(u).name).join(", "),
        setUuid: t.set ?? undefined,
        artistUuid: t.artists.value[0],
    }));
}

export function HomePage() {
    const [albums, setAlbums] = useState<Set[]>([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [query, setQuery] = useState("");
    const [sort, setSort] = useState("name");
    const [singles, setSingles] = useState(false);
    const [count, setCount] = useState(PAGE);

    const [tracks, setTracks] = useState<Track[] | null>(null);
    const [shelves, setShelves] = useState<HomeSection[]>([]);

    useEffect(() => {
        API.listTracks(50).then(setTracks).catch(() => setTracks([]));
        API.home()
            .then(d => setShelves(d.sections.filter(s => s.tracks.length > 0).slice(0, 4)))
            .catch(() => { /* personalised shelves are optional */ });
    }, []);

    useEffect(() => {
        let cancelled = false;
        const timer = setTimeout(() => {
            setLoading(true);
            API.listAlbums({
                limit: count,
                offset: 0,
                q: query.trim(),
                sort,
                minTracks: singles ? 1 : 2,
            })
                .then((r) => {
                    if (cancelled) return;
                    setAlbums(r.albums);
                    setTotal(r.total);
                    setError(null);
                })
                .catch(() => {
                    if (cancelled) return;
                    setAlbums([]);
                    setTotal(0);
                    setError("Could not load albums. Check the connection and try again.");
                })
                .finally(() => {
                    if (!cancelled) setLoading(false);
                });
        }, query ? 250 : 0);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [query, sort, singles, count]);

    function changeQuery(value: string) {
        setQuery(value);
        setCount(PAGE);
    }

    function changeSort(value: string) {
        setSort(value ?? "name");
        setCount(PAGE);
    }

    function toggleSingles() {
        setSingles(v => !v);
        setCount(PAGE);
    }

    async function playAlbum(set: Set) {
        try {
            const full = await API.getSet(set.uuid);
            const ts = full.tracks.value;
            if (ts.length === 0) return;
            const list = ts
                .filter(t => t.uuid)
                .map(t => ({
                    id: t.uuid,
                    title: t.name.value,
                    artist: t.artists.value.map(u => parseArtistUuid(u).name).join(", "),
                    setUuid: full.uuid,
                    artistUuid: t.artists.value[0] ?? null,
                }));
            if (list.length > 0) playQueue(list, 0);
        } catch {
            setError("Could not start that album.");
        }
    }

    function playShelf(section: HomeSection) {
        const list = queueFor(section);
        if (list.length) playQueue(list, 0);
    }

    const [hero, second, ...otherShelves] = shelves;
    const skeletonCount = loading && albums.length === 0 ? Math.min(total || PAGE, PAGE) : 0;
    const secondaryAlbum = albums[0] ?? null;

    return (
        <main class="content-home home">
            <div class="container">
                <div class="home-hero-row">
                    {hero ? (
                        <div class="container home-hero hero-primary">
                            <BlobAccent id="blob-3" class="hero-blob blob-tertiary" />
                            <div class="hero-badge"><Sparkles size={18} /> Your music</div>
                            <h2 class="hero-title">{hero.title}</h2>
                            <span class="sand-text dim">A real shelf from your listening history — press play whenever you're ready.</span>
                            <div class="hero-actions">
                                <button type="button" class="button sand-btn sand-btn--primary hero-play" onClick={() => playShelf(hero)}>
                                    <Play size={18} /> Play {hero.title}
                                </button>
                                <span class="sand-text dim">{`${hero.tracks.length} tracks`}</span>
                            </div>
                        </div>
                    ) : (
                        <div class="container home-hero hero-primary">
                            <BlobAccent id="blob-3" class="hero-blob blob-tertiary" />
                            <div class="hero-badge"><Sparkles size={18} /> Your library</div>
                            <h2 class="hero-title">Start with your music</h2>
                            <span class="sand-text dim">Add music and real shelves built from plays and likes appear here.</span>
                            <div class="hero-actions">
                                <a class="button sand-btn sand-btn--primary hero-play" href="/upload">Add music</a>
                            </div>
                        </div>
                    )}

                    <div class="container home-hero hero-secondary">
                        <BlobAccent id="blob-5" class="hero-blob blob-secondary" />
                        {second ? (
                            <>
                                <div class="hero-badge"><Disc3 size={16} /> From your listening</div>
                                <h3 class="hero-title">{second.title}</h3>
                                <span class="sand-text dim">Built from plays and likes on this server.</span>
                                <div class="hero-actions">
                                    <button type="button" class="button sand-btn sand-btn--secondary hero-play" onClick={() => playShelf(second)}>
                                        <Play size={16} /> Play
                                    </button>
                                    <span class="sand-text dim">{`${second.tracks.length} tracks`}</span>
                                </div>
                            </>
                        ) : secondaryAlbum ? (
                            <>
                                <div class="hero-badge"><Disc3 size={16} /> From your library</div>
                                <h3 class="hero-title">{artistNames(secondaryAlbum) || secondaryAlbum.name.value}</h3>
                                <span class="sand-text dim">{`${secondaryAlbum.tracks.value.length} tracks in this album.`}</span>
                                <div class="hero-actions">
                                    <button type="button" class="button sand-btn sand-btn--secondary hero-play" onClick={() => void playAlbum(secondaryAlbum)}>
                                        <Play size={16} /> Play album
                                    </button>
                                </div>
                            </>
                        ) : (
                            <>
                                <div class="hero-badge"><Disc3 size={16} /> Your library</div>
                                <h3 class="hero-title">Albums live here</h3>
                                <span class="sand-text dim">Nothing is invented while your library is empty.</span>
                                <div class="hero-actions">
                                    <a class="button sand-btn sand-btn--secondary hero-play" href="/playlists">Open library</a>
                                </div>
                            </>
                        )}
                    </div>
                </div>

                {otherShelves.length > 0 && (
                    <div class="container home-shelves">
                        <div class="container shelves-head">
                            <h3>From your listening</h3>
                            <span class="sand-text dim">Built from plays and likes on this server</span>
                        </div>
                        <div class="shelf-chips">
                            {otherShelves.map(section => (
                                <button
                                    type="button"
                                    key={section.title}
                                    class="button sand-btn sand-btn--secondary shelf-chip"
                                    title={`Play ${section.title}`}
                                    onClick={() => playShelf(section)}
                                >
                                    <Play size={14} /> {section.title}
                                </button>
                            ))}
                        </div>
                        {otherShelves.map(section => (
                            <div key={section.title} class="container home-shelf">
                                <div class="container shelf-head">
                                    <h3>{section.title}</h3>
                                    <button type="button" class="button sand-btn sand-btn--secondary" title={`Play ${section.title}`} onClick={() => playShelf(section)}>
                                        <Play size={14} /> Play
                                    </button>
                                </div>
                                <TrackList tracks={section.tracks.slice(0, 8)} showDuration={true} />
                            </div>
                        ))}
                    </div>
                )}

                <div class="container home-library">
                    <h2>Albums</h2>
                    <div class="container album-controls">
                        <label class="control-with-icon">
                            <ListFilter size={15} aria-hidden="true" />
                            <input
                                class="sand-input album-filter"
                                placeholder="Filter albums"
                                value={query}
                                onInput={(e) => changeQuery((e.target as HTMLInputElement).value)}
                            />
                        </label>
                        <label class="control-with-icon">
                            <ArrowDownUp size={15} aria-hidden="true" />
                            <select
                                class="sand-select album-sort"
                                value={sort}
                                onChange={(e) => changeSort((e.target as HTMLSelectElement).value)}
                            >
                                {SORTS.map(o => (
                                    <option key={o.value} value={o.value}>{o.label}</option>
                                ))}
                            </select>
                        </label>
                        <button
                            type="button"
                            class={singles ? "button sand-btn sand-btn--primary" : "button sand-btn sand-btn--secondary"}
                            title="Include one-song albums"
                            onClick={toggleSingles}
                        >
                            <Disc3 size={15} /> Singles
                        </button>
                        {!loading && (
                            <span class="sand-text dim">{`${total} album${total == 1 ? "" : "s"}`}</span>
                        )}
                    </div>

                    {error && <span class="sand-text error">{error}</span>}

                    {loading && albums.length === 0
                        ? (
                            <div class="album-grid skeleton-grid">
                                {[...Array(skeletonCount)].map((_, i) => (
                                    <div key={i} class="skeleton-card">
                                        <div class="skeleton-cover" />
                                        <div class="skeleton-title" />
                                        <div class="skeleton-sub" />
                                    </div>
                                ))}
                            </div>
                        )
                        : albums.length === 0
                            ? (
                                <EmptyState
                                    icon={<Disc3 size={22} />}
                                    title={query ? "No matching albums" : "No albums yet"}
                                    body={query
                                        ? `Nothing matches “${query}”. Try a different filter.`
                                        : "Add music from the top bar and it will show up here."}
                                />
                            )
                            : (
                                <div class="album-grid">
                                    {albums.map(a => (
                                        <SetCard
                                            key={a.uuid}
                                            set={a}
                                            subtitle={artistNames(a) || a.artistName}
                                            onPlay={() => playAlbum(a)}
                                        />
                                    ))}
                                </div>
                            )}

                    {!loading && albums.length > 0 && albums.length < total && (
                        <button
                            type="button"
                            class="button sand-btn sand-btn--secondary load-more"
                            onClick={() => setCount(c => c + PAGE)}
                        >
                            Load more
                        </button>
                    )}
                </div>

                <div class="container home-songs">
                    <h2>Songs</h2>
                    {tracks != null && <TrackList tracks={tracks} />}
                </div>
            </div>
        </main>
    );
}
