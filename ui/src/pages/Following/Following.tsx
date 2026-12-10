/** Followed artists, playlists and YouTube channels.
 *
 * The server checks every follow every four hours and keeps an inbox of new
 * items; this page only reads that state, toggles follows and turns a new
 * YouTube item into a normal download request. Rebuilt on native sandUI
 * primitives so it matches every other page at any width.
 */
import { useEffect, useState } from "preact/hooks";
import {
    Check, ListMusic, Music, Plus, Radio, RefreshCw, Trash2,
} from "lucide-preact";
import { API } from "../../common/net/api";

import "./style.css";

type Follow = {
    id: number;
    kind: string;
    target: string;
    source_url: string;
    last_checked: number;
    last_error: string;
    unseen: number;
};

type FollowUpdate = {
    id: number;
    follow_id: number;
    kind: string;
    follow: string;
    item_key: string;
    title: string;
    artist: string;
    url: string;
    track_id: number | null;
    seen: boolean;
};

type PlaylistRow = { id: number; name: string };
type FollowsPayload = { follows?: Follow[]; check_seconds?: number; unseen?: number };
type UpdatesPayload = { updates?: FollowUpdate[]; unseen?: number };

/** "3h ago" label for a follow's last check. */
function ago(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds <= 0) return "not checked yet";
    if (seconds < 90) return "checked just now";
    if (seconds < 3600) return `checked ${Math.round(seconds / 60)}m ago`;
    if (seconds < 86400) return `checked ${Math.round(seconds / 3600)}h ago`;
    return `checked ${Math.round(seconds / 86400)}d ago`;
}

function lastChecked(ms: number): string {
    const stamp = Number(ms) || 0;
    return stamp > 0 ? ago(Date.now() / 1000 - stamp) : "not checked yet";
}

/** Local playlists open in the app; a YouTube target opens on YouTube. */
function followHref(follow: Follow): { href: string; external: boolean } | null {
    const source = String(follow.source_url || "");
    if (source.startsWith("playlist:")) {
        const id = source.slice("playlist:".length);
        return /^\d+$/.test(id) ? { href: `/playlist/${id}`, external: false } : null;
    }
    if (/^https:\/\//.test(source)) return { href: source, external: true };
    return null;
}

export function FollowingPage() {
    const [follows, setFollows] = useState<Follow[] | null>(null);
    const [updates, setUpdates] = useState<FollowUpdate[]>([]);
    const [playlists, setPlaylists] = useState<PlaylistRow[]>([]);
    const [unseen, setUnseen] = useState(0);
    const [checkSeconds, setCheckSeconds] = useState(4 * 60 * 60);
    const [artist, setArtist] = useState("");
    const [playlistId, setPlaylistId] = useState("");
    const [link, setLink] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    function load() {
        API.follows()
            .then((d: FollowsPayload) => {
                setFollows(d.follows ?? []);
                setUnseen(Number(d.unseen ?? 0));
                if (d.check_seconds) setCheckSeconds(Number(d.check_seconds));
            })
            .catch(e => {
                setFollows([]);
                setError(e instanceof Error ? e.message : String(e));
            });
        API.followUpdates()
            .then((d: UpdatesPayload) => {
                setUpdates(d.updates ?? []);
                setUnseen(Number(d.unseen ?? 0));
            })
            .catch(() => setUpdates([]));
        API.listPlaylists()
            .then(d => setPlaylists(d.playlists ?? []))
            .catch(() => setPlaylists([]));
    }

    useEffect(load, []);

    async function run(action: () => Promise<unknown>, done: string) {
        if (busy) return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            await action();
            setNotice(done);
            load();
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(false);
        }
    }

    function followArtist() {
        const name = artist.trim();
        if (!name) return;
        void run(async () => {
            await API.followArtist(name);
            setArtist("");
        }, `Following ${name}. New tracks show up here.`);
    }

    function followPlaylist() {
        const id = Number(playlistId);
        if (!id) return;
        void run(async () => {
            await API.followPlaylist(id);
            setPlaylistId("");
        }, "Following that playlist.");
    }

    function followLink() {
        const url = link.trim();
        if (!url) return;
        void run(async () => {
            await API.followYoutube(url);
            setLink("");
        }, "Following that YouTube playlist or channel.");
    }

    function unfollow(follow: Follow) {
        void run(() => API.unfollow(follow.id), `Unfollowed ${follow.target}.`);
    }

    function addToLibrary(update: FollowUpdate) {
        void run(
            () => API.requestFollowUpdate(update.id),
            `Queued ${update.title}. It appears in the library once the download finishes.`,
        );
    }

    function markRead() {
        void run(() => API.markFollowUpdatesRead(), "Inbox marked as read.");
    }

    const newItems = updates.filter(u => !u.seen).length;

    return (
        <main class="content-following following-page">
            <div class="container">
                <div class="container following-head">
                    <Radio size={20} aria-hidden="true" />
                    <h2>Following</h2>
                    {unseen > 0 && <span class="following-badge">{unseen} new</span>}
                    <button
                        type="button"
                        class="button sand-btn sand-btn--secondary"
                        disabled={busy}
                        onClick={load}
                    >
                        <RefreshCw size={16} /> Refresh
                    </button>
                </div>
                <p class="sand-text dim following-note">
                    Artists, playlists and YouTube channels you follow are checked
                    every {Math.max(1, Math.round(checkSeconds / 3600))} hours.
                    Nothing downloads by itself — new songs wait in your inbox.
                </p>

                {error && <span class="sand-text error following-status" role="alert">{error}</span>}
                {notice && <span class="sand-text following-status status" role="status">{notice}</span>}

                <section class="container following-create" aria-label="Follow something new">
                    <div class="container following-field">
                        <label class="container sand-field">
                            <span class="label">Artist in the library</span>
                            <input
                                class="sand-input"
                                value={artist}
                                placeholder="Artist name"
                                onInput={e => setArtist((e.target as HTMLInputElement).value)}
                                onKeyDown={e => {
                                    if ((e as KeyboardEvent).key === "Enter") followArtist();
                                }}
                            />
                        </label>
                        <button
                            type="button"
                            class="button sand-btn sand-btn--primary"
                            disabled={busy || artist.trim() === ""}
                            onClick={followArtist}
                        >
                            <Plus size={16} /> Follow artist
                        </button>
                    </div>

                    <div class="container following-field">
                        <label class="container sand-field">
                            <span class="label">Your playlist</span>
                            <select
                                class="sand-select"
                                value={playlistId}
                                onChange={e => setPlaylistId((e.target as HTMLSelectElement).value)}
                            >
                                <option value="">Choose a playlist…</option>
                                {playlists.map(p => (
                                    <option key={p.id} value={String(p.id)}>{p.name}</option>
                                ))}
                            </select>
                        </label>
                        <button
                            type="button"
                            class="button sand-btn sand-btn--primary"
                            disabled={busy || playlistId === ""}
                            onClick={followPlaylist}
                        >
                            <ListMusic size={16} /> Follow playlist
                        </button>
                    </div>

                    <div class="container following-field">
                        <label class="container sand-field">
                            <span class="label">YouTube playlist or channel</span>
                            <input
                                class="sand-input"
                                value={link}
                                placeholder="https://www.youtube.com/@artist"
                                onInput={e => setLink((e.target as HTMLInputElement).value)}
                                onKeyDown={e => {
                                    if ((e as KeyboardEvent).key === "Enter") followLink();
                                }}
                            />
                        </label>
                        <button
                            type="button"
                            class="button sand-btn sand-btn--primary"
                            disabled={busy || link.trim() === ""}
                            onClick={followLink}
                        >
                            <Music size={16} /> Follow link
                        </button>
                    </div>
                </section>

                <section class="container following-section" aria-labelledby="following-followed">
                    <h3 id="following-followed">Followed</h3>
                    {follows == null
                        ? <span class="sand-text dim">Loading follows…</span>
                        : follows.length === 0
                            ? (
                                <span class="sand-text dim">
                                    Nothing followed yet. Follow an artist, one of your
                                    playlists, or a YouTube channel above.
                                </span>
                            )
                            : (
                                <ul class="following-list">
                                    {follows.map(follow => {
                                        const link = followHref(follow);
                                        return (
                                        <li key={follow.id} class="following-row">
                                            <span class="following-kind">
                                                {follow.kind === "artist" ? "Artist" : "Playlist"}
                                            </span>
                                            {link ? (
                                                <a
                                                    class="following-target clip"
                                                    href={link.href}
                                                    target={link.external ? "_blank" : undefined}
                                                    rel={link.external ? "noreferrer" : undefined}
                                                >{follow.target}</a>
                                            ) : (
                                                <span class="following-target clip">{follow.target}</span>
                                            )}
                                            <span class="sand-text dim following-meta">
                                                {follow.last_error
                                                    ? `Last check failed: ${follow.last_error}`
                                                    : lastChecked(follow.last_checked)}
                                                {follow.unseen > 0 ? ` · ${follow.unseen} new` : ""}
                                            </span>
                                            <button
                                                type="button"
                                                class="button sand-btn sand-btn--secondary following-unfollow"
                                                disabled={busy}
                                                onClick={() => unfollow(follow)}
                                            >
                                                <Trash2 size={15} /> Unfollow
                                            </button>
                                        </li>
                                        );
                                    })}
                                </ul>
                            )}
                </section>

                <section class="container following-section" aria-labelledby="following-inbox">
                    <div class="container following-inbox-head">
                        <h3 id="following-inbox">New for you</h3>
                        {newItems > 0 && <span class="following-badge">{newItems} new</span>}
                        {newItems > 0 && (
                            <button
                                type="button"
                                class="button sand-btn sand-btn--secondary"
                                disabled={busy}
                                onClick={markRead}
                            >
                                <Check size={15} /> Mark all read
                            </button>
                        )}
                    </div>
                    {updates.length === 0
                        ? (
                            <span class="sand-text dim">
                                No new songs yet. The first check of a follow only records
                                what is already there.
                            </span>
                        )
                        : (
                            <ul class="following-list">
                                {updates.map(update => (
                                    <li key={update.id} class={"following-row" + (update.seen ? " is-seen" : "")}>
                                        <span class="following-item">
                                            <span class="following-target clip">{update.title}</span>
                                            <span class="sand-text dim following-meta clip">
                                                {update.artist || "Unknown artist"} · {update.follow}
                                            </span>
                                        </span>
                                        {update.track_id ? (
                                            <span class="following-kind">In library</span>
                                        ) : (
                                            <button
                                                type="button"
                                                class="button sand-btn sand-btn--primary"
                                                disabled={busy}
                                                onClick={() => addToLibrary(update)}
                                            >
                                                <Plus size={15} /> Add to library
                                            </button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                </section>
            </div>
        </main>
    );
}
