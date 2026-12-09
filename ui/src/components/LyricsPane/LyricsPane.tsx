/** Full-screen Now Playing lyrics pane.
 *
 * Renders over a heavily blurred, soft pastel background. Top header has a
 * small brand mark + "NOW PLAYING", a segmented tab bar (Up next / Lyrics /
 * Details) and a pill Close button. The body shows the lyric lines with the
 * active line bolded inside a translucent rounded bar. A bottom playback bar
 * carries the thumbnail, title, transport and a progress scrubber.
 */
import { useEffect, useRef, useState } from "preact/hooks";
import { X, SkipBack, SkipForward, Play, Pause } from "lucide-preact";
import { API } from "../../common/net/api";
import {
    duration,
    formatTime,
    isPlaying,
    nowPlaying,
    playNext,
    playPrev,
    playQueueIndex,
    position,
    queue,
    queueIndex,
    seekTo,
    togglePlay,
} from "../../common/player";
import { TrackCover } from "../Library/Image";
import "./style.css";

type LrcLine = { time: number; text: string };

function parseLrc(text: string): LrcLine[] {
    const lines = text.split(/\r?\n/);
    const out: LrcLine[] = [];
    const tagRe = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
    for (const raw of lines) {
        const times: number[] = [];
        let lastIndex = 0;
        let m: RegExpExecArray | null = null;
        tagRe.lastIndex = 0;
        while ((m = tagRe.exec(raw)) !== null) {
            const min = parseInt(m[1], 10);
            const sec = parseInt(m[2], 10);
            const ms = m[3] ? parseInt(String(m[3]).padEnd(3, "0"), 10) : 0;
            times.push(min * 60 + sec + ms / 1000);
            lastIndex = tagRe.lastIndex;
        }
        const lyric = raw.slice(lastIndex).trim();
        if (/^\[(ar|ti|al|by|offset|re|ue):/i.test(raw)) continue;
        if (times.length && lyric) {
            for (const t of times) out.push({ time: t, text: lyric });
        } else if (!times.length && lyric) {
            out.push({ time: -1, text: lyric });
        }
    }
    out.sort((a, b) => a.time - b.time);
    return out;
}

type Tab = "upnext" | "lyrics" | "details";

export function LyricsPane({ onClose }: { onClose: () => void }) {
    const track = nowPlaying.value;
    const trackId = String(track?.id ?? "");
    const [tab, setTab] = useState<Tab>("lyrics");
    const [lines, setLines] = useState<LrcLine[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeIndex, setActiveIndex] = useState(-1);
    const containerRef = useRef<HTMLDivElement>(null);
    const programmaticRef = useRef(false);

    useEffect(() => {
        if (!trackId) return;
        let cancelled = false;
        setLoading(true);
        setError(null);
        API.lyrics(trackId)
            .then((d) => {
                if (cancelled) return;
                const parsed = parseLrc(d.lyrics || "");
                setLines(parsed);
                setLoading(false);
            })
            .catch((e) => {
                if (cancelled) return;
                setError(e instanceof Error ? e.message : String(e));
                setLoading(false);
            });
        return () => { cancelled = true; };
    }, [trackId]);

    useEffect(() => {
        if (tab !== "lyrics" || lines.length === 0) return;
        const now = position.value;
        let idx = -1;
        for (let i = lines.length - 1; i >= 0; i--) {
            if (lines[i].time >= 0 && lines[i].time <= now) { idx = i; break; }
        }
        setActiveIndex(idx);
    }, [tab, lines, position.value]);

    // Close on Escape and keep the page behind the overlay from scrolling.
    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            if (e.key === "Escape") onClose();
        }
        window.addEventListener("keydown", onKey);
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            window.removeEventListener("keydown", onKey);
            document.body.style.overflow = previous;
        };
    }, [onClose]);

    // auto-scroll to active
    useEffect(() => {
        if (tab !== "lyrics" || activeIndex < 0) return;
        const el = containerRef.current;
        if (!el) return;
        const node = el.querySelector(`[data-line="${activeIndex}"]`) as HTMLElement | null;
        if (!node) return;
        const elRect = el.getBoundingClientRect();
        const nodeRect = node.getBoundingClientRect();
        const offset = nodeRect.top - elRect.top + el.scrollTop - elRect.height / 2 + nodeRect.height / 2;
        programmaticRef.current = true;
        el.scrollTo({ top: offset, behavior: "smooth" });
        window.setTimeout(() => { programmaticRef.current = false; }, 600);
    }, [activeIndex]);

    const playing = isPlaying.value;
    const pos = position.value;
    const dur = duration.value || 0;
    const pct = dur > 0 ? Math.min(100, (pos / dur) * 100) : 0;

    return (
        <div class="lyrics-pane" role="dialog" aria-label="Lyrics">
            <div class="lyrics-pane-bg" aria-hidden="true" />
            <header class="lyrics-pane-head">
                <div class="lyrics-pane-brand">
                    <span class="lyrics-pane-dot" />
                    <span class="lyrics-pane-nowplaying">NOW PLAYING</span>
                </div>
                <nav class="lyrics-pane-tabs" role="tablist" aria-label="Now playing">
                    {([
                        { id: "upnext", label: "Up next" },
                        { id: "lyrics", label: "Lyrics" },
                        { id: "details", label: "Details" },
                    ] as { id: Tab; label: string }[]).map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            role="tab"
                            class={`lyrics-pane-tab${tab === t.id ? " active" : ""}`}
                            aria-selected={tab === t.id}
                            onClick={() => setTab(t.id)}
                        >
                            {t.label}
                        </button>
                    ))}
                </nav>
                <button type="button" class="lyrics-pane-close" onClick={onClose} aria-label="Close">
                    <X size={16} /> Close
                </button>
            </header>

            <main class="lyrics-pane-body" ref={containerRef}>
                {tab === "lyrics" && (
                    <>
                        {loading && <div class="lyrics-pane-state">Loading lyrics…</div>}
                        {error && <div class="lyrics-pane-state error">{error}</div>}
                        {!loading && !error && lines.length === 0 && (
                            <div class="lyrics-pane-state">No lyrics found for this track.</div>
                        )}
                        {!loading && !error && lines.length > 0 && (
                            <div class="lyrics-pane-lines">
                                {lines.map((line, i) => {
                                    const active = i === activeIndex;
                                    return (
                                        <div
                                            key={i}
                                            data-line={i}
                                            class={`lyrics-pane-line${active ? " active" : ""}`}
                                        >
                                            {line.text}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </>
                )}
                {tab === "upnext" && (
                    <div class="lyrics-pane-lines">
                        {queue.value.length === 0 && <div class="lyrics-pane-state">Nothing queued.</div>}
                        {queue.value.map((t, i) => (
                            <div
                                key={`${t.id}-${i}`}
                                class={`lyrics-pane-line${i === queueIndex.value ? " active" : ""}`}
                                onClick={() => playQueueIndex(i)}
                            >
                                {t.title} — {t.artist}
                            </div>
                        ))}
                    </div>
                )}
                {tab === "details" && (
                    <div class="lyrics-pane-lines">
                        <div class="lyrics-pane-line">
                            <strong>{track?.title}</strong>
                        </div>
                        <div class="lyrics-pane-line dim">{track?.artist}</div>
                        <div class="lyrics-pane-line dim">{track?.album}</div>
                    </div>
                )}
            </main>

            <footer class="lyrics-pane-bar">
                <div class="lyrics-pane-track">
                    <div class="lyrics-pane-thumb">
                        {trackId ? <TrackCover uuid={trackId} lazy /> : null}
                    </div>
                    <div class="lyrics-pane-title">{track?.title ?? "Nothing playing"}</div>
                </div>
                <div class="lyrics-pane-transport">
                    <button type="button" class="lyrics-pane-btn" onClick={() => playPrev()} aria-label="Previous">
                        <SkipBack size={18} />
                    </button>
                    <button
                        type="button"
                        class="lyrics-pane-btn primary"
                        aria-label={playing ? "Pause" : "Play"}
                        onClick={() => togglePlay()}
                    >
                        {playing ? <Pause size={18} /> : <Play size={18} />}
                    </button>
                    <button type="button" class="lyrics-pane-btn" onClick={() => playNext()} aria-label="Next">
                        <SkipForward size={18} />
                    </button>
                </div>
                <div class="lyrics-pane-progress">
                    <span class="lyrics-pane-time">{formatTime(pos)}</span>
                    <div class="lyrics-pane-scrubber" onClick={(e) => {
                        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                        const ratio = (e.clientX - rect.left) / rect.width;
                        if (dur > 0) seekTo(ratio * dur);
                    }}>
                        <div class="lyrics-pane-scrubber-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <span class="lyrics-pane-time">{formatTime(dur)}</span>
                </div>
            </footer>
        </div>
    );
}
