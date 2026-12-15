/** Full-page search. The topbar popout is for quick jumps; this view groups
 *  every result by type so a broad query is still browsable.
 *  Rebuilt on native sandUI primitives.
 */
import { useEffect, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { Search as SearchIcon } from "lucide-preact";
import { API } from "../../common/net/api";
import type { SearchItem } from "../../common/net/types";
import { SearchItemElem } from "../../components/SearchBar/SearchItem";

import "./style.css";

type Group = "artist" | "set" | "track";
const GROUPS: [Group, string][] = [
    ["artist", "Artists"],
    ["set", "Albums"],
    ["track", "Tracks"],
];

export function SearchPage() {
    const loc = useLocation();
    const query = String(loc.query.q ?? "");
    const [text, setText] = useState(query);
    const [items, setItems] = useState<SearchItem[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => { setText(query); }, [query]);

    useEffect(() => {
        let cancelled = false;
        if (!query.trim()) {
            setItems([]);
            return;
        }
        setItems(null);
        setError(null);
        API.search(query)
            .then(r => { if (!cancelled) setItems(r); })
            .catch(e => {
                if (!cancelled) { setError(String(e)); setItems([]); }
            });
        return () => { cancelled = true; };
    }, [query]);

    function submit(value: string) {
        const q = value.trim();
        loc.route(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
    }

    return (
        <main class="content-search search-page">
            <div class="container">
                <h2>Search</h2>
                <label class="container search-page-field">
                    <SearchIcon size={18} aria-hidden="true" />
                    <input
                        class="sand-input"
                        type="search"
                        value={text}
                        placeholder="Songs, albums, artists…"
                        aria-label="Search songs, albums and artists"
                        onInput={(e) => setText((e.target as HTMLInputElement).value)}
                        onKeyDown={(e) => {
                            if ((e as KeyboardEvent).key === "Enter") {
                                submit((e.target as HTMLInputElement).value);
                            }
                        }}
                    />
                </label>
                {error && <span class="sand-text error">{error}</span>}
                {!query ? (
                    <span class="sand-text dim">Search for a song, album, or artist. Tip: press / from anywhere.</span>
                ) : items == null ? (
                    <span class="sand-text dim">Searching…</span>
                ) : items.length === 0 ? (
                    <span class="sand-text dim">{`No results for “${query}”. Try a different name or artist.`}</span>
                ) : (
                    <div class="container search-groups">
                        {GROUPS.map(([kind, label]) => {
                            const group = items.filter(i => i.type === kind);
                            if (group.length === 0) return null;
                            return (
                                <div class="container" key={kind}>
                                    <h3>{label}</h3>
                                    <div class="container search-results">
                                        {group.map(i => (
                                            <SearchItemElem key={`${i.type}-${i.uuid}`} item={i} />
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </main>
    );
}
