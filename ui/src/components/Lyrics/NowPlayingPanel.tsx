/** Synced lyrics panel.
 *
 * One now-playing surface with a single tab group: Lyrics, Up next, Devices.
 * On wide shells it is a real column beside the page; below 1100px it overlays
 * the page. Lyrics are fetched (cached server-side), parsed from LRC into
 * {time, text} lines and the current line is highlighted as the track plays.
 */
import { useEffect, useRef, useState, useCallback } from "preact/hooks";
import {
    AArrowDown,
    AArrowUp,
    AudioLines,
    AudioWaveform,
    ListMusic,
    LocateFixed,
    Maximize2,
    ExternalLink,
    MicVocal,
    MonitorSmartphone,
    Pause,
    Play,
    Radio,
    SkipBack,
    SkipForward,
    Sparkles,
    X,
} from "lucide-preact";
import { EmptyState } from "../EmptyState/EmptyState";
import { CoverArt } from "../Library/CoverArt";
import { tier } from "../../common/responsive";
import {
    LyricVisualizer,
    VISUALIZER_LABELS,
    VISUALIZER_MODES,
    readVisualizerMode,
    saveVisualizerMode,
    type VisualizerMode,
} from "./LyricVisualizer";
import { API } from "../../common/net/api";
import {
    autoplay,
    currentId,
    duration,
    formatTime,
    isPlaying,
    nowPlaying,
    nowPlayingTab,
    playNext,
    playPrev,
    playQueueIndex,
    position,
    queue,
    queueIndex,
    seekTo,
    setAutoplay,
    togglePlay,
    type NowPlayingTab,
} from "../../common/player";

import "./style.css";

type LrcLine = { time: number; text: string };

const SIZE_KEY = "glassmusic:lyricsSize";

const VISUALIZER_ICONS = {
    bars: AudioLines,
    wave: AudioWaveform,
    glow: Sparkles,
};

const TABS: { id: NowPlayingTab; label: string; icon: typeof MicVocal }[] = [
    { id: "lyrics", label: "Lyrics", icon: MicVocal },
    { id: "queue", label: "Up next", icon: ListMusic },
    { id: "devices", label: "Devices", icon: MonitorSmartphone },
];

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

        // Skip metadata lines like [ar:], [ti:], [al:], [by:], [offset:]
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

function sourceLabel(source: string, synced: boolean): string {
    const s = (source || "").toLowerCase();
    const via = s.includes("lrclib") ? "via LRCLIB" : s.includes("stored") ? "stored" : "";
    return synced ? `Synced${via ? ` · ${via}` : ""}` : `Plain${via ? ` · ${via}` : ""}`;
}

export function NowPlayingPanel() {
    const tab = nowPlayingTab.value;
    const track = nowPlaying.value;
    const trackId = String(currentId.value ?? nowPlaying.value?.id ?? "");
    const [lines, setLines] = useState<LrcLine[]>([]);
    const [synced, setSynced] = useState(false);
    const [source, setSource] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [size, setSize] = useState(() => {
        const v = localStorage.getItem(SIZE_KEY);
        return v ? parseFloat(v) : 1;
    });
    const [manualScroll, setManualScroll] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const [visualizerMode, setVisualizerMode] = useState<VisualizerMode>(readVisualizerMode);
    const [singMode, setSingMode] = useState(false);

    const containerRef = useRef<HTMLDivElement>(null);
    const scrollTimeoutRef = useRef<number>(0);
    const programmaticScrollRef = useRef(false);
    const initialScrollRef = useRef(true);
    const sizeRef = useRef(size);
    sizeRef.current = size;
    const open = tab != null;

    useEffect(() => {
        localStorage.setItem("glassmusic:lyricsOpen", tab === "lyrics" ? "true" : "false");
    }, [tab]);

    useEffect(() => {
        localStorage.setItem(SIZE_KEY, String(size));
    }, [size]);

    useEffect(() => {
        saveVisualizerMode(visualizerMode);
    }, [visualizerMode]);

    // Sing Mode is a display mode only, and only real LRC timestamps earn it.
    useEffect(() => {
        if (!synced) setSingMode(false);
    }, [synced]);

    const changeSize = useCallback((delta: number) => {
        setSize((s) => {
            return Math.min(1.8, Math.max(0.6, s + delta));
        });
    }, []);

    const scrollToActive = useCallback(() => {
        const el = containerRef.current;
        if (!el || activeIndex < 0) return;
        const node = el.querySelector(`[data-line="${activeIndex}"]`);
        if (!node) return;
        const elRect = el.getBoundingClientRect();
        const nodeRect = node.getBoundingClientRect();
        // Do not scroll when the active line already starts inside the view or
        // sits just under the sticky header. On a tall fresh panel, also keep
        // the top still when the active line is only just below the first
        // screen; otherwise opening clips the track header under the tabs.
        const visibleTop = elRect.top + 76;
        if (nodeRect.top >= visibleTop && nodeRect.top <= elRect.bottom - 24) return;
        if (initialScrollRef.current && elRect.height >= 400
            && nodeRect.top - elRect.top <= elRect.height * 1.1) return;
        initialScrollRef.current = false;
        const offset = Math.max(
            0,
            nodeRect.top - elRect.top + el.scrollTop - elRect.height / 2 + nodeRect.height / 2 - 38,
        );
        programmaticScrollRef.current = true;
        el.scrollTo({ top: offset, behavior: "smooth" });
        window.clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = window.setTimeout(() => {
            programmaticScrollRef.current = false;
        }, 600);
    }, [activeIndex]);

    const jumpToCurrent = useCallback(() => {
        setManualScroll(false);
        scrollToActive();
    }, [scrollToActive]);

    useEffect(() => {
        if (!trackId) return;
        let cancelled = false;
        initialScrollRef.current = true;
        setLoading(true);
        setError(null);
        API.lyrics(trackId)
            .then((d) => {
                if (cancelled) return;
                const text = d.lyrics || "";
                const parsed = parseLrc(text);
                setLines(parsed);
                setSynced(parsed.some((l) => l.time >= 0));
                setSource(d.source || "");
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
        if (!open || tab !== "lyrics") return;
        let scheduled = false;
        function onTime() {
            if (manualScroll) return;
            if (scheduled) return;
            scheduled = true;
            requestAnimationFrame(() => {
                scheduled = false;
                const now = position.value;
                let idx = -1;
                for (let i = lines.length - 1; i >= 0; i--) {
                    if (lines[i].time >= 0 && lines[i].time <= now) {
                        idx = i;
                        break;
                    }
                }
                setActiveIndex(idx);
                if (idx >= 0) scrollToActive();
            });
        }
        const unsub = position.subscribe(onTime);
        onTime();
        return () => {
            unsub();
            window.clearTimeout(scrollTimeoutRef.current);
        };
    }, [open, tab, lines, manualScroll, scrollToActive]);

    function onContainerScroll() {
        if (programmaticScrollRef.current) return;
        setManualScroll(true);
        window.clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = window.setTimeout(() => setManualScroll(false), 400);
    }

    if (!open || !trackId) return null;

    const missing = loading === false && lines.length === 0 && !error;
    const showLyrics = lines.length > 0 && !error && !loading;
    const phone = tier.value === "phone";
    const progressPct = duration.value > 0
        ? Math.min(100, Math.max(0, (position.value / duration.value) * 100))
        : 0;

    return (
        <aside
            id="now-playing-panel"
            class="now-playing-panel"
            role="dialog"
            aria-modal={phone ? "true" : undefined}
            aria-label="Now playing"
            ref={containerRef}
            onScroll={onContainerScroll}
        >
            {phone && (
                <div class="np-sheet-now">
                    <span class="np-sheet-grabber" aria-hidden="true" />
                    {track && (
                        <>
                            <div class="np-sheet-row">
                                <CoverArt
                                    class="np-sheet-art"
                                    src={API.getTrackCoverUrl(String(currentId.value ?? track.id))}
                                    name={track.title}
                                    kind="track"
                                    alt=""
                                />
                                <span class="np-sheet-meta">
                                    <span class="np-sheet-title">{track.title}</span>
                                    <span class="np-sheet-artist">{track.artist}</span>
                                </span>
                            </div>
                            <div class="np-sheet-controls">
                                <button
                                    type="button"
                                    class="button sand-icon-btn"
                                    title="Previous"
                                    aria-label="Previous"
                                    onClick={playPrev}
                                >
                                    <SkipBack size={20} />
                                </button>
                                <button
                                    type="button"
                                    class="np-sheet-play"
                                    title={isPlaying.value ? "Pause" : "Play"}
                                    aria-label={isPlaying.value ? "Pause" : "Play"}
                                    onClick={togglePlay}
                                >
                                    {isPlaying.value ? <Pause size={22} /> : <Play size={22} />}
                                </button>
                                <button
                                    type="button"
                                    class="button sand-icon-btn"
                                    title="Next"
                                    aria-label="Next"
                                    onClick={() => playNext()}
                                >
                                    <SkipForward size={20} />
                                </button>
                            </div>
                            <div class="np-sheet-progress">
                                <span class="np-sheet-time">{formatTime(position.value)}</span>
                                <span
                                    class="np-sheet-rail"
                                    role="progressbar"
                                    aria-label="Track progress"
                                    aria-valuemin={0}
                                    aria-valuemax={Math.round(duration.value)}
                                    aria-valuenow={Math.round(position.value)}
                                >
                                    <span style={{ width: `${progressPct}%` }} />
                                </span>
                                <span class="np-sheet-time">{formatTime(duration.value)}</span>
                            </div>
                        </>
                    )}
                </div>
            )}
            <header class="np-head">
                <div class="sheet-tabs" role="tablist" aria-label="Player panel">
                    {TABS.map(({ id, label, icon: Icon }) => (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            class="sheet-tab"
                            aria-selected={tab === id}
                            aria-pressed={tab === id}
                            onClick={() => { nowPlayingTab.value = id; }}
                        >
                            <Icon size={16} aria-hidden="true" /> {label}
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    class="button sand-icon-btn np-close"
                    title="Close panel"
                    aria-label="Close panel"
                    onClick={() => { nowPlayingTab.value = null; }}
                >
                    <X size={16} />
                </button>
            </header>

            {tab === "lyrics" && (
                <>
                    <div class="np-controls">
                        <div class="visualizer-modes" role="group" aria-label="Lyric visualizer mode">
                            {VISUALIZER_MODES.map((mode) => {
                                const Icon = VISUALIZER_ICONS[mode];
                                const active = visualizerMode === mode;
                                return (
                                    <button
                                        key={mode}
                                        type="button"
                                        class={`visualizer-mode${active ? " visualizer-mode-active" : ""}`}
                                        title={`${VISUALIZER_LABELS[mode]} visualizer`}
                                        aria-label={`${VISUALIZER_LABELS[mode]} visualizer mode`}
                                        aria-pressed={active}
                                        onClick={() => setVisualizerMode(mode)}
                                    >
                                        <Icon size={14} aria-hidden="true" />
                                    </button>
                                );
                            })}
                        </div>
                        {source && <span class="np-source">{sourceLabel(source, synced)}</span>}
                        {synced && (
                            <button
                                type="button"
                                class={singMode ? "button np-btn accent" : "button np-btn"}
                                title="Larger karaoke-style lines. This does not record your voice."
                                aria-pressed={singMode}
                                onClick={() => setSingMode(v => !v)}
                            >
                                <MicVocal size={14} /> {singMode ? "Reading" : "Sing along"}
                            </button>
                        )}
                        <a
                            class="button sand-icon-btn"
                            href="/lyrics"
                            title="Open full-screen lyrics"
                            aria-label="Open full-screen lyrics"
                        >
                            <ExternalLink size={14} />
                        </a>
                        <button
                            type="button"
                            class="button sand-icon-btn"
                            title="Smaller text"
                            aria-label="Smaller text"
                            onClick={() => changeSize(-0.15)}
                            disabled={size <= 0.6}
                        >
                            <AArrowDown size={14} />
                        </button>
                        <button
                            type="button"
                            class="button sand-icon-btn"
                            title="Larger text"
                            aria-label="Larger text"
                            onClick={() => changeSize(0.15)}
                            disabled={size >= 1.8}
                        >
                            <AArrowUp size={14} />
                        </button>
                        {manualScroll && synced && (
                            <button
                                type="button"
                                class="button np-btn accent"
                                title="Jump to current line"
                                onClick={jumpToCurrent}
                            >
                                <LocateFixed size={14} /> Jump to current
                            </button>
                        )}
                        <a
                            class="button np-btn np-fullscreen-link"
                            href="/lyrics"
                            title="Open full-screen lyrics"
                        >
                            <Maximize2 size={14} /> Full screen
                        </a>
                    </div>

                    {error && (
                        <div class="lyrics-state">
                            <span class="error">{error}</span>
                            <button
                                type="button"
                                class="retry"
                                onClick={() => {
                                    setLoading(true);
                                    setError(null);
                                    void API.lyrics(trackId)
                                        .then((d) => {
                                            const parsed = parseLrc(d.lyrics || "");
                                            setLines(parsed);
                                            setSynced(parsed.some((l) => l.time >= 0));
                                            setSource(d.source || "");
                                            setLoading(false);
                                        })
                                        .catch((e) => {
                                            setError(e instanceof Error ? e.message : String(e));
                                            setLoading(false);
                                        });
                                }}
                            >
                                Try again
                            </button>
                        </div>
                    )}
                    {loading && !error && (
                        <div class="lyrics-state">
                            <span class="dim">Loading lyrics…</span>
                        </div>
                    )}
                    {missing && !error && !loading && (
                        <EmptyState
                            class="lyrics-empty"
                            icon={<MicVocal size={22} />}
                            title="No lyrics found"
                            body="This track does not have a synced or plain lyrics file yet."
                        />
                    )}
                    {showLyrics && (
                        <LyricVisualizer mode={visualizerMode} activeIndex={activeIndex} />
                    )}
                    {showLyrics && (
                        <div
                            class={`lyrics-text${singMode && synced ? " sing-along" : ""}`}
                            style={{ fontSize: `${sizeRef.current}rem` }}
                        >
                            {lines.map((line, i) => {
                                const active = i === activeIndex;
                                return (
                                    <div
                                        key={i}
                                        data-line={i}
                                        class={`lyrics-line${active ? " lyrics-line-active" : ""}${synced ? "" : " lyrics-line-static"}`}
                                        onClick={() => {
                                            if (line.time >= 0) {
                                                setManualScroll(false);
                                                seekTo(line.time);
                                                setActiveIndex(i);
                                                scrollToActive();
                                            }
                                        }}
                                    >
                                        {line.text}
                                    </div>
                                );
                            })}
                            {synced && activeIndex < 0 && position.value > 0 && (
                                <div class="lyrics-state" style={{ alignItems: "center" }}>
                                    <span class="dim">Waiting for the track to start…</span>
                                </div>
                            )}
                        </div>
                    )}
                </>
            )}

            {tab === "queue" && <QueueTab />}
            {tab === "devices" && <DevicesTab />}
        </aside>
    );
}

/** Up next: the live queue plus the autoplay switch. */
function QueueTab() {
    const tracks = queue.value;
    return (
        <div class="np-queue">
            <div class="np-section-head">
                <span class="dim">
                    {`${tracks.length} track${tracks.length === 1 ? "" : "s"}`}
                </span>
            </div>
            {tracks.length === 0 && (
                <p class="np-empty">Nothing queued — play an album to fill this up.</p>
            )}
            <div class="queue-list">
                {tracks.map((t, i) => (
                    <button
                        type="button"
                        key={`${t.id}-${i}`}
                        class={`queue-row${i === queueIndex.value ? " queue-row-active" : ""}`}
                        aria-current={i === queueIndex.value}
                        onClick={() => playQueueIndex(i)}
                    >
                        <span class="queue-num dim">{i + 1}</span>
                        <span class="queue-info">
                            <span class="queue-title-text">{t.title}</span>
                            <span class="queue-artist-text">{t.artist}</span>
                        </span>
                        {i === queueIndex.value && (
                            <span class="dim">{formatTime(position.value)}</span>
                        )}
                    </button>
                ))}
                <button
                    type="button"
                    class={`queue-row queue-autoplay${autoplay.value ? " queue-row-active" : ""}`}
                    aria-pressed={autoplay.value}
                    title={autoplay.value ? "Autoplay on — similar tracks are added at the end" : "Autoplay off"}
                    onClick={() => setAutoplay(!autoplay.value)}
                >
                    <Radio size={15} />
                    <span class="queue-info">
                        <span class="queue-title-text">Autoplay</span>
                        <span class="queue-artist-text">
                            {autoplay.value ? "On — keep the music going" : "Off"}
                        </span>
                    </span>
                </button>
            </div>
        </div>
    );
}

/** Devices: where playback can go, and a link to the full pairing page. */
function DevicesTab() {
    const [devices, setDevices] = useState<any[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        API.devices()
            .then((d) => { if (!cancelled) setDevices(d.devices ?? []); })
            .catch((e) => {
                if (cancelled) return;
                setError(e instanceof Error ? e.message : String(e));
                setDevices([]);
            });
        return () => { cancelled = true; };
    }, []);

    return (
        <div class="np-devices">
            <div class="np-section-head">
                <span class="dim">Playback devices on this account</span>
            </div>
            {error && <span class="error status-line" role="status">{error}</span>}
            {devices == null && <p class="np-empty">Loading devices…</p>}
            {devices != null && devices.length === 0 && (
                <p class="np-empty">No other devices yet. Open glassmusic on another device to connect it.</p>
            )}
            {devices != null && devices.map((d: any) => (
                <div class="np-device" key={d.id}>
                    <MonitorSmartphone size={18} aria-hidden="true" />
                    <span class="np-device-name">
                        {d.name || d.user_agent || "Unknown device"}
                    </span>
                    {d.is_active && <span class="np-device-tag">Playing here</span>}
                </div>
            ))}
            <a class="button np-btn np-devices-link" href="/devices">
                Manage devices
            </a>
        </div>
    );
}
