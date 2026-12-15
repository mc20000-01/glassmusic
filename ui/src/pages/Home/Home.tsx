/** Home: a cover collage that reflects the library, one tab per personalised
 *  shelf (with a play-all on the section header), then the album library and
 *  recent songs. Rebuilt on native sandUI primitives.
 */
import { useEffect, useState } from "preact/hooks";
import { ArrowDownUp, Disc3, ListFilter, Play, Sparkles } from "lucide-preact";
import { BlobAccent } from "../../components/Playful/BlobAccent";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { SetCard } from "../../components/Library/Card";
import { SetCover } from "../../components/Library/Image";
import { TrackList } from "../../components/TrackList/TrackList";
import { API, parseArtistUuid } from "../../common/net/api";
import type { HomeSection, Set, Track } from "../../common/net/types";
import { playQueue } from "../../common/player";

import "./style.css";

const PAGE = 60;
const COLLAGE = 4;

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

/** Placeholder shelf while /api/home is in flight: same shape, no jumping. */
function ShelfSkeleton() {
    return (
        <section class="home-shelves" aria-hidden="true">
            <div class="shelf-tabs skeleton-tabs">
                {[0, 1, 2].map(i => <span key={i} class="skeleton-tab" />)}
            </div>
            <div class="home-shelf">
                <div class="shelf-head">
                    <span class="skeleton-line skeleton-title-line" />
                    <span class="skeleton-line skeleton-pill" />
                </div>
                {[0, 1, 2, 3, 4].map(i => (
                    <div key={i} class="skeleton-track">
                        <span class="skeleton-thumb" />
                        <span class="skeleton-line skeleton-row-line" />
                    </div>
                ))}
            </div>
        </section>
    );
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
    const [shelves, setShelves] = useState<HomeSection[] | null>(null);
    const [activeShelf, setActiveShelf] = useState(0);

    useEffect(() => {
        API.listTracks(50).then(setTracks).catch(() => setTracks([]));
        API.home()
            .then(d => setShelves(d.sections.filter(s => s.tracks.length > 0).slice(0, 4)))
            .catch(() => { /* personalised shelves are optional */ setShelves([]); });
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
                    setError("Couldn’t load your library right now. Check your connection and try again.");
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
            setError("Couldn’t start that album. Please try again.");
        }
    }

    function playShelf(section: HomeSection) {
        const list = queueFor(section);
        if (list.length) playQueue(list, 0);
    }

    const shelfIndex = shelves && shelves.length > 0
        ? Math.min(activeShelf, shelves.length - 1)
        : 0;
    const hero = shelves?.[0] ?? null;
    const active = shelves?.[shelfIndex] ?? null;
    const collage = albums.slice(0, COLLAGE);
    const skeletonCount = loading && albums.length === 0 ? Math.min(total || PAGE, PAGE) : 0;

    return (
        <main class="content-home home">
            <div class="container">
                <section class="home-hero" aria-label="Your music">
                    <div class="hero-copy">
                        <span class="hero-badge"><Sparkles size={16} /> Your music</span>
                        <h2 class="hero-title">
                            {hero ? hero.title : "Your music, ready when you are"}
                        </h2>
                        <p class="hero-sub">
                            {hero
                                ? `${hero.tracks.length} track${hero.tracks.length === 1 ? "" : "s"} picked from what you’ve been playing and liking.`
                                : "Add a song or album to get started. Your mixes and recent picks will show up here as you listen."}
                        </p>
                        <div class="hero-actions">
                            {hero ? (
                                <button
                                    type="button"
                                    class="button sand-btn sand-btn--primary hero-play"
                                    onClick={() => playShelf(hero)}
                                >
                                    <Play size={18} /> Play all
                                </button>
                            ) : (
                                <a class="button sand-btn sand-btn--primary hero-play" href="/upload">
                                    Add music
                                </a>
                            )}
                        </div>
                    </div>
                    <div class="hero-collage" aria-hidden="true">
                        {collage.length > 0 ? (
                            collage.map(a => (
                                <div key={a.uuid} class="collage-cell">
                                    <SetCover set={a} lazy />
                                </div>
                            ))
                        ) : (
                            <div class="collage-empty">
                                <BlobAccent id="blob-3" class="hero-blob blob-tertiary" />
                            </div>
                        )}
                    </div>
                </section>

                {shelves == null ? (
                    <ShelfSkeleton />
                ) : active ? (
                    <section class="home-shelves" aria-label="From your listening">
                        <div class="shelf-tabs" role="tablist" aria-label="Personalised shelves">
                            {shelves.map((section, i) => (
                                <button
                                    key={section.title}
                                    type="button"
                                    role="tab"
                                    class="shelf-tab"
                                    aria-selected={i === shelfIndex}
                                    aria-pressed={i === shelfIndex}
                                    onClick={() => setActiveShelf(i)}
                                >
                                    {section.title}
                                </button>
                            ))}
                        </div>
                        <div class="home-shelf">
                            <div class="shelf-head">
                                <h3>{active.title}</h3>
                                <span class="sand-text dim">
                                    {`${active.tracks.length} track${active.tracks.length === 1 ? "" : "s"}`}
                                </span>
                                <button
                                    type="button"
                                    class="button sand-btn sand-btn--secondary shelf-play"
                                    title={`Play ${active.title}`}
                                    onClick={() => playShelf(active)}
                                >
                                    <Play size={15} /> Play all
                                </button>
                            </div>
                            <TrackList
                                tracks={active.tracks.slice(0, 8)}
                                showDuration={true}
                                showAlbum={true}
                            />
                        </div>
                    </section>
                ) : null}

                <section class="home-library" aria-labelledby="home-albums">
                    <div class="home-library-head">
                        <h2 id="home-albums">Albums</h2>
                        <div class="album-controls">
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
                                aria-pressed={singles}
                                onClick={toggleSingles}
                            >
                                <Disc3 size={15} /> Singles
                            </button>
                            {!loading && (
                                <span class="sand-text dim">{`${total} album${total == 1 ? "" : "s"}`}</span>
                            )}
                        </div>
                    </div>

                    {error && <span class="sand-text error">{error}</span>}

                    {loading && albums.length === 0 ? (
                        <div class="album-grid skeleton-grid" aria-hidden="true">
                            {[...Array(skeletonCount)].map((_, i) => (
                                <div key={i} class="skeleton-card">
                                    <div class="skeleton-cover" />
                                    <div class="skeleton-title" />
                                    <div class="skeleton-sub" />
                                </div>
                            ))}
                        </div>
                    ) : albums.length === 0 ? (
                        <EmptyState
                            icon={<Disc3 size={22} />}
                            title={query ? "No matching albums" : "No albums yet"}
                            body={query
                                ? `Nothing matches “${query}”. Try another search or clear the filter.`
                                : "When you add music, your albums will show up here."}
                        />
                    ) : (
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
                </section>

                <section class="home-songs" aria-labelledby="home-songs">
                    <h2 id="home-songs">Songs</h2>
                    {tracks == null ? (
                        <div class="song-skeleton" aria-hidden="true">
                            {[0, 1, 2, 3, 4].map(i => (
                                <div key={i} class="skeleton-track">
                                    <span class="skeleton-thumb" />
                                    <span class="skeleton-line skeleton-row-line" />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <TrackList tracks={tracks} showDuration={true} showAlbum={true} />
                    )}
                </section>
            </div>
        </main>
    );
}
