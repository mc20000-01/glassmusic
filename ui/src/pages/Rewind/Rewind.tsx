/** Rewind: opt-in monthly and yearly listening recaps.
 *
 *  Everything is computed server-side and frozen in SQLite; this page only
 *  renders the JSON, manages the private share link and points at the
 *  server-rendered exports (poster, GIF, video and slideshow).
 *  Rebuilt on native sandUI primitives.
 */
import { useCallback, useEffect, useState } from "preact/hooks";
import {
    Check, ChevronLeft, ChevronRight, Clock, Disc3, Download, Film, Flame,
    Image, Link2, Lock, Music, RefreshCw, Sparkles, Star, Zap,
} from "lucide-preact";
import { API } from "../../common/net/api";

import "./style.css";

type Totals = {
    plays?: number;
    minutes?: number;
    tracks?: number;
    artists?: number;
    albums?: number;
    completions?: number;
    skips?: number;
    likes?: number;
    completion_rate?: number;
};

type TrackRow = {
    id: number;
    title: string;
    artist: string;
    album?: string;
    plays: number;
    minutes?: number;
};

type ArtistRow = {
    name: string;
    plays: number;
    tracks: number;
    minutes: number;
};

type RewindSummary = {
    id: number;
    kind: "month" | "year";
    period_key: string;
    label: string;
    starts_at: number;
    ends_at: number;
    generated_at: number;
    timezone: string;
    totals: Totals;
    persona: { key?: string; title?: string; blurb?: string };
    shared: boolean;
    share_url: string;
};

type RewindPayload = {
    enabled: boolean;
    timezone: string;
    snapshots: RewindSummary[];
    windows: { monthly: string; yearly: string };
    retention: string;
};

type RewindDetail = {
    snapshot: RewindSummary;
    data: {
        top_tracks?: TrackRow[];
        top_artists?: ArtistRow[];
        top_albums?: { name: string; artist: string; plays: number; tracks?: number; minutes?: number }[];
        top_genres?: { name: string; plays: number }[];
        new_artists?: string[];
        first_track?: { title?: string; artist?: string; date?: string };
        busiest_day?: { label?: string };
        busiest_hour?: { label?: string };
        longest_streak?: { days?: number };
        monthly?: { key: string; label: string; plays: number; minutes: number }[];
        comparison?: { plays?: number; minutes?: number; plays_delta?: number; minutes_delta?: number };
        persona?: { title?: string; blurb?: string };
        timezone?: string;
        starts_at?: number;
        ends_at?: number;
    };
    share_url: string;
    links: Record<string, string>;
};

function fmt(value: unknown): string {
    const number = Number(value ?? 0);
    return Number.isFinite(number) ? number.toLocaleString() : "0";
}

function range(start: number, end: number): string {
    try {
        const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
        return `${new Date(start * 1000).toLocaleDateString(undefined, opts)} – ${
            new Date(end * 1000).toLocaleDateString(undefined, opts)}`;
    } catch {
        return "";
    }
}

function cover(track: TrackRow): string {
    return `/api/tracks/${track.id}/cover`;
}

export function RewindPage() {
    const [list, setList] = useState<RewindPayload | null>(null);
    const [detail, setDetail] = useState<RewindDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [loadingDetail, setLoadingDetail] = useState(false);
    const [copied, setCopied] = useState(false);

    const open = useCallback(async (id: number) => {
        setLoadingDetail(true);
        try {
            setDetail(await API.rewindDetail(id) as RewindDetail);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setLoadingDetail(false);
        }
    }, []);

    const load = useCallback(async () => {
        try {
            const payload = await API.rewind() as RewindPayload;
            setList(payload);
            setError(null);
            const first = payload.snapshots[0];
            if (first) await open(first.id);
            else setDetail(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }, [open]);

    useEffect(() => { void load(); }, [load]);

    async function toggle(enabled: boolean) {
        setBusy(true);
        try {
            const payload = await API.updateRewind({ enabled }) as RewindPayload;
            setList(payload);
            const first = payload.snapshots[0];
            if (first) await open(first.id);
            else setDetail(null);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(false);
        }
    }

    async function share() {
        if (!detail) return;
        setBusy(true);
        try {
            await API.rewindShare(detail.snapshot.id);
            await open(detail.snapshot.id);
            setCopied(false);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(false);
        }
    }

    async function unshare() {
        if (!detail) return;
        if (!window.confirm("Stop sharing this Rewind? The public link will stop working.")) return;
        setBusy(true);
        try {
            await API.rewindUnshare(detail.snapshot.id);
            await open(detail.snapshot.id);
            setCopied(false);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(false);
        }
    }

    async function copyLink() {
        if (!detail?.share_url) return;
        try {
            await navigator.clipboard.writeText(detail.share_url);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
        } catch {
            setError("Couldn’t copy the link. You can select it and copy it manually.");
        }
    }

    const snapshots = list?.snapshots ?? [];
    const data = detail?.data;
    const totals = detail?.snapshot.totals ?? {};

    return (
        <main class="content-rewind rewind">
            <div class="container">
                <div class="container rewind-head">
                    <span class="rewind-head-icon"><Sparkles size={20} /></span>
                    <div class="container rewind-head-copy">
                        <h2>Rewind</h2>
                        <span class="sand-text dim">Your listening, recapped every month and once a year.</span>
                    </div>
                    <button
                        type="button"
                        class="button sand-btn sand-btn--secondary rewind-refresh"
                        onClick={() => void load()}
                        aria-label="Refresh Rewind"
                    >
                        <RefreshCw size={15} />
                    </button>
                </div>

                {error && <span class="error status-line" role="status">{error}</span>}

                {list == null ? (
                    <span class="sand-text dim">Loading Rewind…</span>
                ) : (
                    <div class="container rewind-body">
                        <div class="container rewind-optin">
                            <div class="container rewind-optin-copy">
                                <h3>{list.enabled ? "Rewind is on" : "Turn on Rewind"}</h3>
                                <span class="sand-text dim">
                                    {list.enabled
                                        ? `Recaps use ${list.timezone}. ${list.retention}`
                                        : "Monthly recaps plus a bigger yearly one on Dec 1. Off by default; share a recap only when you choose."}
                                </span>
                            </div>
                            <button
                                type="button"
                                class={list.enabled
                                    ? "button sand-btn sand-btn--secondary"
                                    : "button sand-btn sand-btn--primary"}
                                disabled={busy}
                                onClick={() => void toggle(!list.enabled)}
                            >
                                {list.enabled ? "Turn off" : "Turn on"}
                            </button>
                        </div>

                        {!list.enabled ? (
                            <div class="container rewind-empty">
                                <Sparkles size={26} />
                                <h3>Nothing is generated yet</h3>
                                <span class="sand-text dim">
                                    Turn Rewind on and the server keeps the current recap plus the two previous ones. Your timezone is reported by this browser, not guessed from an IP.
                                </span>
                                <div class="rewind-window-list">
                                    <span><Clock size={15} /> {list.windows.monthly}</span>
                                    <span><Star size={15} /> {list.windows.yearly}</span>
                                </div>
                            </div>
                        ) : snapshots.length === 0 ? (
                            <div class="container rewind-empty">
                                <Clock size={26} />
                                <h3>Your first recap is on its way</h3>
                                <span class="sand-text dim">
                                    The server generates a monthly recap on the 1st once there is listening data for the previous month. The yearly recap publishes on Dec 1 at 01:00 in your timezone.
                                </span>
                            </div>
                        ) : (
                            <>
                                <div
                                    class="rewind-tabs"
                                    role="tablist"
                                    aria-label="Rewind periods"
                                    onKeyDown={(event) => {
                                        const key = (event as KeyboardEvent).key;
                                        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
                                        const current = detail
                                            ? snapshots.findIndex(s => s.id === detail.snapshot.id)
                                            : -1;
                                        const last = snapshots.length - 1;
                                        const next = key === "Home" || last < 0 ? 0
                                            : key === "End" ? last
                                                : key === "ArrowLeft"
                                                    ? (current <= 0 ? last : current - 1)
                                                    : (current >= last ? 0 : current + 1);
                                        if (next < 0 || !snapshots[next]) return;
                                        event.preventDefault();
                                        void open(snapshots[next].id);
                                        const tabs = (event.currentTarget as HTMLElement)
                                            .querySelectorAll<HTMLButtonElement>('[role="tab"]');
                                        tabs[next]?.focus();
                                    }}
                                >
                                    {snapshots.map((item) => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            role="tab"
                                            id={`rewind-tab-${item.id}`}
                                            aria-controls="rewind-panel"
                                            aria-selected={detail?.snapshot.id === item.id}
                                            class={detail?.snapshot.id === item.id
                                                ? "button sand-btn sand-btn--primary rewind-tab"
                                                : "button sand-btn sand-btn--secondary rewind-tab"}
                                            onClick={() => void open(item.id)}
                                        >
                                            {item.kind === "year" ? <Star size={15} /> : <Clock size={15} />}
                                            <span>{item.label}</span>
                                            {item.shared && <Link2 size={14} aria-label="Shared" />}
                                        </button>
                                    ))}
                                </div>

                                {loadingDetail ? (
                                    <span class="sand-text dim">Loading recap…</span>
                                ) : detail && (
                                    <div
                                        class="rewind-detail"
                                        id="rewind-panel"
                                        role="tabpanel"
                                        aria-labelledby={`rewind-tab-${detail.snapshot.id}`}
                                    >
                                        <section class="rewind-hero">
                                            <span class="rewind-eyebrow">
                                                {detail.snapshot.kind === "year" ? "Yearly Rewind" : "Monthly Rewind"}
                                                {" · "}{detail.snapshot.timezone}
                                            </span>
                                            <h3>{detail.snapshot.label}</h3>
                                            <p class="rewind-range">{range(detail.snapshot.starts_at, detail.snapshot.ends_at)}</p>
                                            <p class="rewind-persona">{data?.persona?.title}</p>
                                            <p class="rewind-blurb">{data?.persona?.blurb}</p>
                                            <div class="rewind-stats">
                                                <div><b>{fmt(totals.minutes)}</b><span>minutes</span></div>
                                                <div><b>{fmt(totals.plays)}</b><span>plays</span></div>
                                                <div><b>{fmt(totals.tracks)}</b><span>tracks</span></div>
                                                <div><b>{fmt(totals.artists)}</b><span>artists</span></div>
                                                <div><b>{fmt(totals.likes)}</b><span>new likes</span></div>
                                                <div><b>{fmt(Math.round((totals.completion_rate ?? 0) * 100))}%</b><span>finished</span></div>
                                            </div>
                                            {data?.comparison && (
                                                <p class="rewind-compare">
                                                    <Zap size={14} />
                                                    {(data.comparison.plays_delta ?? 0) >= 0 ? "Up" : "Down"}
                                                    {" "}{fmt(Math.abs(data.comparison.plays_delta ?? 0))} plays and{" "}
                                                    {fmt(Math.abs(data.comparison.minutes_delta ?? 0))} minutes vs the previous period.
                                                </p>
                                            )}
                                        </section>

                                        <div class="rewind-columns">
                                            <section class="rewind-panel">
                                                <h3>Top tracks</h3>
                                                <ol class="rewind-list">
                                                    {(data?.top_tracks ?? []).slice(0, 6).map((track, i) => (
                                                        <li key={track.id} class="rewind-row">
                                                            <span class="rewind-rank">{String(i + 1).padStart(2, "0")}</span>
                                                            <img class="rewind-thumb" src={cover(track)} alt="" loading="lazy" />
                                                            <span class="rewind-row-copy">
                                                                <strong>{track.title}</strong>
                                                                <span>{track.artist}</span>
                                                            </span>
                                                            <span class="rewind-row-stat">{fmt(track.plays)}<small>plays</small></span>
                                                        </li>
                                                    ))}
                                                </ol>
                                            </section>

                                            <section class="rewind-panel">
                                                <h3>Top artists</h3>
                                                <ol class="rewind-list">
                                                    {(data?.top_artists ?? []).slice(0, 6).map((artist, i) => (
                                                        <li key={artist.name} class="rewind-row rewind-row--compact">
                                                            <span class="rewind-rank">{String(i + 1).padStart(2, "0")}</span>
                                                            <span class="rewind-row-copy">
                                                                <strong>{artist.name}</strong>
                                                                <span>{fmt(artist.tracks)} tracks · {fmt(artist.minutes)} min</span>
                                                            </span>
                                                            <span class="rewind-row-stat">{fmt(artist.plays)}<small>plays</small></span>
                                                        </li>
                                                    ))}
                                                </ol>
                                                <h3 class="rewind-subhead">Albums</h3>
                                                <ol class="rewind-list">
                                                    {(data?.top_albums ?? []).slice(0, 4).map((album, i) => (
                                                        <li key={`${album.name}-${album.plays}-${i}`} class="rewind-row rewind-row--compact">
                                                            <span class="rewind-rank">{String(i + 1).padStart(2, "0")}</span>
                                                            <span class="rewind-row-copy">
                                                                <strong>{album.name}</strong>
                                                                <span>{album.artist}</span>
                                                            </span>
                                                            <span class="rewind-row-stat">{fmt(album.plays)}<small>plays</small></span>
                                                        </li>
                                                    ))}
                                                </ol>
                                            </section>
                                        </div>

                                        <section class="rewind-panel">
                                            <h3>Highlights</h3>
                                            <div class="rewind-highlights">
                                                <div><Disc3 size={16} /><b>{data?.busiest_day?.label ?? "—"}</b><span>busiest day</span></div>
                                                <div><Clock size={16} /><b>{data?.busiest_hour?.label ?? "—"}</b><span>busiest hour</span></div>
                                                <div><Flame size={16} /><b>{fmt(data?.longest_streak?.days)} days</b><span>longest streak</span></div>
                                                <div><Music size={16} /><b>{data?.first_track?.title ?? "—"}</b><span>first track</span></div>
                                            </div>
                                            <div class="rewind-genres">
                                                {(data?.top_genres ?? []).map((genre) => (
                                                    <span key={genre.name}>{genre.name}<b>{fmt(genre.plays)}</b></span>
                                                ))}
                                            </div>
                                        </section>

                                        {!!data?.monthly?.length && (
                                            <section class="rewind-panel">
                                                <h3>Month by month</h3>
                                                <div class="rewind-chart" aria-hidden="true">
                                                    {data.monthly.map((month) => {
                                                        const top = Math.max(1, ...data.monthly!.map(m => m.plays || 0));
                                                        const pct = Math.max(2, Math.round((month.plays || 0) * 100 / top));
                                                        return (
                                                            <span key={month.key} class="rewind-bar">
                                                                <i style={{ height: `${pct}%` }} />
                                                                <b>{month.label}</b>
                                                            </span>
                                                        );
                                                    })}
                                                </div>
                                            </section>
                                        )}

                                        <section class="rewind-panel rewind-share">
                                            <div class="container rewind-share-head">
                                                <div>
                                                    <h3>Share &amp; export</h3>
                                                    <span class="sand-text dim">
                                                        {detail.share_url
                                                            ? "Anyone with the private link can view this recap. Revoke it any time."
                                                            : "Sharing is off. Exports below stay private until you create a link."}
                                                    </span>
                                                </div>
                                                {detail.share_url
                                                    ? <span class="rewind-badge"><Link2 size={14} /> Shared</span>
                                                    : <span class="rewind-badge rewind-badge--quiet"><Lock size={14} /> Private</span>}
                                            </div>

                                            {detail.share_url ? (
                                                <div class="rewind-share-link">
                                                    <input readOnly value={detail.share_url} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} />
                                                    <button
                                                        type="button"
                                                        class="button sand-btn sand-btn--secondary"
                                                        onClick={() => void copyLink()}
                                                        aria-label="Copy share link"
                                                    >
                                                        {copied ? <Check size={15} /> : <Link2 size={15} />}
                                                        {copied ? "Copied" : "Copy"}
                                                    </button>
                                                    <a class="button sand-btn sand-btn--secondary" href={detail.share_url} target="_blank" rel="noreferrer">Open</a>
                                                    <button
                                                        type="button"
                                                        class="button sand-btn sand-btn--danger"
                                                        disabled={busy}
                                                        onClick={() => void unshare()}
                                                    >
                                                        Revoke
                                                    </button>
                                                </div>
                                            ) : (
                                                <button
                                                    type="button"
                                                    class="button sand-btn sand-btn--primary"
                                                    disabled={busy}
                                                    onClick={() => void share()}
                                                >
                                                    <Link2 size={15} /> Create private link
                                                </button>
                                            )}

                                            <div class="rewind-exports">
                                                <a class="button sand-btn sand-btn--secondary" href={`/api/rewind/${detail.snapshot.id}/export/json`}>
                                                    <Download size={15} /> JSON
                                                </a>
                                                <a class="button sand-btn sand-btn--secondary" href={`/api/rewind/${detail.snapshot.id}/export/png`}>
                                                    <Image size={15} /> PNG poster
                                                </a>
                                                <a class="button sand-btn sand-btn--secondary" href={`/api/rewind/${detail.snapshot.id}/export/gif`}>
                                                    <Image size={15} /> GIF
                                                </a>
                                                <a class="button sand-btn sand-btn--secondary" href={`/api/rewind/${detail.snapshot.id}/export/mp4`}>
                                                    <Film size={15} /> Video
                                                </a>
                                                <a class="button sand-btn sand-btn--secondary" href={`/api/rewind/${detail.snapshot.id}/slideshow`} target="_blank" rel="noreferrer">
                                                    <Sparkles size={15} /> Slideshow
                                                </a>
                                            </div>
                                            {detail.share_url && (
                                                <p class="rewind-download-note">
                                                    Public downloads:{" "}
                                                    <a href={detail.links.png}>PNG</a> · <a href={detail.links.gif}>GIF</a> ·{" "}
                                                    <a href={detail.links.mp4}>video</a> · <a href={detail.links.slideshow}>slideshow</a>
                                                </p>
                                            )}
                                        </section>

                                        <div class="container rewind-nav">
                                            <button
                                                type="button"
                                                class="button sand-btn sand-btn--secondary"
                                                disabled={snapshots.findIndex(s => s.id === detail.snapshot.id) <= 0}
                                                onClick={() => {
                                                    const index = snapshots.findIndex(s => s.id === detail.snapshot.id);
                                                    if (index > 0) void open(snapshots[index - 1].id);
                                                }}
                                            >
                                                <ChevronLeft size={15} /> Newer
                                            </button>
                                            <span>{detail.snapshot.kind === "year" ? "Year" : "Month"} · generated {new Date(detail.snapshot.generated_at * 1000).toLocaleDateString()}</span>
                                            <button
                                                type="button"
                                                class="button sand-btn sand-btn--secondary"
                                                disabled={snapshots.findIndex(s => s.id === detail.snapshot.id) >= snapshots.length - 1}
                                                onClick={() => {
                                                    const index = snapshots.findIndex(s => s.id === detail.snapshot.id);
                                                    if (index >= 0 && index < snapshots.length - 1) void open(snapshots[index + 1].id);
                                                }}
                                            >
                                                Older <ChevronRight size={15} />
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}
            </div>
        </main>
    );
}
