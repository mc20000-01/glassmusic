/** Bottom player bar: artwork, transport (prev / play-pause / next / shuffle /
 *  repeat / volume / queue), a seek bar with filled progress, the track title
 *  and artist as links, and the lyrics toggle. Also installs Media Session and
 *  the full set of legacy keyboard shortcuts. Rebuilt on sandUI primitives.
 */
import { useEffect, useRef, useState } from "preact/hooks";
import {
    Ellipsis,
    Heart,
    ListMusic,
    MicVocal,
    Pause,
    Play,
    Radio,
    Repeat,
    Shuffle,
    SkipBack,
    SkipForward,
    Volume2,
    VolumeX,
    X,
} from "lucide-preact";
import {
    autoplay,
    currentId,
    currentLiked,
    duration,
    formatTime,
    isPlaying,
    nowPlaying,
    playError,
    playNext,
    playPrev,
    playQueueIndex,
    queue,
    queueIndex,
    queueOpen,
    repeatMode,
    seekTo,
    setAutoplay,
    setShuffle,
    setVolume,
    shuffleEnabled,
    cycleRepeat,
    toggleCurrentLike,
    togglePlay,
    toggleMute,
    position,
} from "../../common/player";
import { API } from "../../common/net/api";
import { playfulMotion, prefersReducedMotion, volume } from "../../common/prefs";
import { useCoverColour } from "../../common/dynamic-colour";
import { CoverArt } from "../Library/CoverArt";
import { LyricsPanel } from "../Lyrics/LyricsPanel";

import "./style.css";

function setLinkHref(uuid: string): string {
    return `/set/${uuid}`;
}

export function PlayerBar() {
    const track = nowPlaying.value;
    const coverSrc = track ? API.getTrackCoverUrl(String(currentId.value ?? track.id)) : "";
    useCoverColour(coverSrc);
    const [showLyrics, setShowLyrics] = useState(() => {
        const v = localStorage.getItem("mcmusic:lyricsOpen");
        return v === "true";
    });
    const [muted, setMuted] = useState(false);
    const showQueue = queueOpen;
    const [seekHover, setSeekHover] = useState<number | null>(null);
    const [seekDragging, setSeekDragging] = useState(false);
    const [volumeHover, setVolumeHover] = useState<number | null>(null);
    const [volumeDragging, setVolumeDragging] = useState(false);
    const [moreOpen, setMoreOpen] = useState(false);
    const seekRef = useRef<HTMLDivElement>(null);
    const volRef = useRef<HTMLDivElement>(null);

    if (!track) return null;

    const setUuid = (track as any).setUuid ?? null;
    const artistUuid = (track as any).artistUuid ?? null;
    const album = (track as any).album ?? "";

    // Persist lyrics open/closed.
    useEffect(() => {
        localStorage.setItem("mcmusic:lyricsOpen", showLyrics ? "true" : "false");
    }, [showLyrics]);

    // A drag can end outside the thin slider tracks; always release it.
    useEffect(() => {
        if (!seekDragging && !volumeDragging) return;
        const stop = () => {
            setSeekDragging(false);
            setVolumeDragging(false);
        };
        window.addEventListener("mouseup", stop);
        return () => window.removeEventListener("mouseup", stop);
    }, [seekDragging, volumeDragging]);

    // Media Session API (lock screen, media keys, artwork).
    useEffect(() => {
        if (!("mediaSession" in navigator)) return;
        const cover = `/api/tracks/${currentId.value ?? track.id}/cover`;
        navigator.mediaSession.metadata = new MediaMetadata({
            title: track.title,
            artist: track.artist,
            album,
            artwork: [{ src: cover, sizes: "512x512", type: "image/jpeg" }],
        });
        const setHandler = (action: string) => {
            switch (action) {
                case "play":
                case "pause":
                    togglePlay();
                    break;
                case "previoustrack":
                    playPrev();
                    break;
                case "nexttrack":
                    playNext();
                    break;
            }
        };
        for (const action of ["play", "pause", "previoustrack", "nexttrack"]) {
            try { (navigator.mediaSession as any).setActionHandler(action, setHandler); } catch { /* noop */ }
        }
        return () => {
            for (const action of ["play", "pause", "previoustrack", "nexttrack"]) {
                try { (navigator.mediaSession as any).setActionHandler(action, null); } catch { /* noop */ }
            }
        };
    }, [track.id, track.title, track.artist, album]);

    // Global keyboard controls — the full legacy shortcut set.
    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            const target = e.target as HTMLElement | null;
            const editing = target instanceof HTMLInputElement ||
                target instanceof HTMLTextAreaElement ||
                target instanceof HTMLSelectElement ||
                !!target?.isContentEditable;

            if (e.key === "Escape") {
                if (editing) target?.blur?.();
                queueOpen.value = false;
                setShowLyrics(false);
                setMoreOpen(false);
                return;
            }
            if (editing) return;

            if (e.key === " ") { e.preventDefault(); togglePlay(); return; }
            if (e.key === "ArrowLeft") {
                e.preventDefault();
                if (e.shiftKey) playPrev();
                else seekTo(Math.max(0, position.value - 5));
                return;
            }
            if (e.key === "ArrowRight") {
                e.preventDefault();
                if (e.shiftKey) playNext();
                else seekTo(Math.min(duration.value, position.value + 5));
                return;
            }
            if (e.shiftKey && e.key === "ArrowUp") {
                e.preventDefault(); setVolume(Math.min(1, volume.value + 0.05)); return;
            }
            if (e.shiftKey && e.key === "ArrowDown") {
                e.preventDefault(); setVolume(Math.max(0, volume.value - 0.05)); return;
            }
            if (e.key === "/") {
                e.preventDefault();
                document.getElementById("global-search")?.focus();
                return;
            }
            const k = e.key.toLowerCase();
            if (k === "m") { toggleMute(); return; }
            if (k === "l") { void toggleCurrentLike(); return; }
            if (k === "q") { queueOpen.value = !queueOpen.value; return; }
        }
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [position.value, duration.value]);

    const playedPct = duration.value > 0 ? (position.value / duration.value) * 100 : 0;
    const isMutedEffective = muted || volume.value <= 0;
    const wavePlaying = isPlaying.value && playfulMotion.value && !prefersReducedMotion();

    function seekAt(clientX: number): number | null {
        const rect = seekRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0) return null;
        const frac = (clientX - rect.left) / rect.width;
        return Math.max(0, Math.min(duration.value, frac * duration.value));
    }

    function volumeAt(clientX: number): number | null {
        const rect = volRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0) return null;
        const frac = (clientX - rect.left) / rect.width;
        return Math.max(0, Math.min(1, frac));
    }

    function onSeekMove(clientX: number) {
        const t = seekAt(clientX);
        if (t == null) return;
        setSeekHover(t);
        if (seekDragging) seekTo(t);
    }

    function onVolumeMove(clientX: number) {
        const v = volumeAt(clientX);
        if (v == null) return;
        setVolumeHover(v);
        if (volumeDragging) setVolume(v);
    }

    function toggleMuteButton() {
        if (volume.value <= 0) {
            setVolume(0.8);
            if (muted) { toggleMute(); setMuted(false); }
            return;
        }
        setMuted(!muted);
        toggleMute();
    }

    const queueTracks = queue.value;

    return (
        <>
            <LyricsPanel
                trackId={track.id}
                open={showLyrics}
                onOpen={() => setShowLyrics(true)}
                onClose={() => setShowLyrics(false)}
                onQueue={() => { setShowLyrics(false); queueOpen.value = true; }}
            />
            <footer id="player-bar">
                <div class="player">
                    <div class="art-wrap">
                        <CoverArt
                            class="art"
                            src={coverSrc}
                            name={track.title}
                            kind="track"
                            alt=""
                            onClick={() => { if (setUuid) window.location.href = setLinkHref(setUuid); }}
                        />
                    </div>

                    <div class="transport">
                        <button type="button" class="button sand-icon-btn" title="Previous" aria-label="Previous" onClick={playPrev}>
                            <SkipBack size={17} />
                        </button>
                        <button
                            type="button"
                            title={isPlaying.value ? "Pause" : "Play"}
                            aria-label={isPlaying.value ? "Pause" : "Play"}
                            onClick={togglePlay}
                            class={isPlaying.value ? "button play-pause sand-icon-btn playing" : "button play-pause sand-icon-btn"}
                        >
                            {isPlaying.value ? <Pause size={19} /> : <Play size={19} />}
                        </button>
                        <button type="button" class="button sand-icon-btn" title="Next" aria-label="Next" onClick={() => playNext()}>
                            <SkipForward size={17} />
                        </button>
                        <button
                            type="button"
                            title={shuffleEnabled.value ? "Shuffle on" : "Shuffle off"}
                            aria-label={shuffleEnabled.value ? "Shuffle on" : "Shuffle off"}
                            class={shuffleEnabled.value ? "button control-shuffle sand-icon-btn accent" : "button control-shuffle sand-icon-btn"}
                            onClick={() => setShuffle(!shuffleEnabled.value)}
                        >
                            <Shuffle size={16} />
                        </button>
                        <button
                            type="button"
                            title={repeatMode.value === "one" ? "Repeat one" : repeatMode.value === "all" ? "Repeat all" : "Repeat off"}
                            aria-label={repeatMode.value === "one" ? "Repeat one" : repeatMode.value === "all" ? "Repeat all" : "Repeat off"}
                            class={repeatMode.value !== "off" ? "button control-repeat sand-icon-btn accent" : "button control-repeat sand-icon-btn"}
                            onClick={() => cycleRepeat()}
                        >
                            <Repeat size={16} />
                        </button>
                    </div>

                    <div class="meta">
                        <div class="title-row">
                            <a
                                href={setUuid ? setLinkHref(setUuid) : "/"}
                                class="title-link"
                                title={track.title}
                                onClick={(e) => {
                                    if (setUuid) { e.preventDefault(); window.location.href = setLinkHref(setUuid); }
                                }}
                            >
                                {track.title}
                            </a>
                        </div>
                        <div class="artist-row">
                            {artistUuid ? (
                                <a
                                    href={`/artist/${artistUuid}`}
                                    class="artist-link"
                                    title={track.artist}
                                    onClick={(e) => { e.preventDefault(); window.location.href = `/artist/${artistUuid}`; }}
                                >
                                    {track.artist}
                                </a>
                            ) : (
                                <span class="artist-link">{track.artist}</span>
                            )}
                        </div>
                        {playError.value && (
                            <span class="play-error" role="status">{playError.value}</span>
                        )}
                    </div>

                    <div class="seek-wrap">
                        <div
                            class="seek-track"
                            ref={seekRef}
                            onMouseMove={(e) => onSeekMove(e.clientX)}
                            onMouseLeave={() => { setSeekHover(null); setSeekDragging(false); }}
                            onMouseDown={(e) => {
                                const t = seekAt(e.clientX);
                                if (t == null) return;
                                seekTo(t);
                                setSeekHover(t);
                                setSeekDragging(true);
                            }}
                            onMouseUp={() => setSeekDragging(false)}
                            role="slider"
                            aria-label="Seek"
                            aria-valuenow={position.value}
                            aria-valuemin={0}
                            aria-valuemax={duration.value}
                            aria-valuetext={`${formatTime(position.value)} of ${formatTime(duration.value)}`}
                            tabIndex={0}
                            onKeyDown={(e) => {
                                const max = duration.value;
                                if (e.key === "ArrowLeft") { e.preventDefault(); seekTo(Math.max(0, position.value - 5)); }
                                else if (e.key === "ArrowRight") { e.preventDefault(); seekTo(Math.min(max, position.value + 5)); }
                                else if (e.key === "Home") { e.preventDefault(); seekTo(0); }
                                else if (e.key === "End") { e.preventDefault(); seekTo(max); }
                            }}
                        >
                            <div class="seek-fill" style={{ width: `${playedPct}%` }}>
                                {wavePlaying && (
                                    <svg class="seek-wave" viewBox="0 0 120 12" preserveAspectRatio="none" aria-hidden="true">
                                        <path d="M0 6 Q3 3 6 6 T12 6 T18 6 T24 6 T30 6 T36 6 T42 6 T48 6 T54 6 T60 6 T66 6 T72 6 T78 6 T84 6 T90 6 T96 6 T102 6 T108 6 T114 6 T120 6" />
                                    </svg>
                                )}
                            </div>
                            {seekHover != null && !seekDragging && duration.value > 0 && (
                                <div class="seek-preview" style={{ left: `${(seekHover / duration.value) * 100}%` }}>
                                    {formatTime(seekHover)}
                                </div>
                            )}
                            <div class="seek-thumb" style={{ left: `${playedPct}%` }} />
                        </div>
                        <div class="seek-times">
                            <span class="dim">{formatTime(position.value)}</span>
                            <span class="dim">{formatTime(duration.value)}</span>
                        </div>
                    </div>

                    <div class="volume-wrap">
                        <button
                            type="button"
                            title={isMutedEffective ? "Unmute" : "Mute"}
                            aria-label={isMutedEffective ? "Unmute" : "Mute"}
                            class="button sand-icon-btn"
                            onClick={toggleMuteButton}
                        >
                            {isMutedEffective ? <VolumeX size={16} /> : <Volume2 size={16} />}
                        </button>
                        <div
                            class="volume-track"
                            ref={volRef}
                            role="slider"
                            aria-label="Volume"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round(Math.max(0, volume.value) * 100)}
                            tabIndex={0}
                            onKeyDown={(e) => {
                                if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                                    e.preventDefault();
                                    setVolume(Math.max(0, volume.value - 0.05));
                                } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                                    e.preventDefault();
                                    setVolume(Math.min(1, volume.value + 0.05));
                                } else if (e.key === "Home") {
                                    e.preventDefault();
                                    setVolume(0);
                                } else if (e.key === "End") {
                                    e.preventDefault();
                                    setVolume(1);
                                }
                            }}
                            onMouseMove={(e) => onVolumeMove(e.clientX)}
                            onMouseLeave={() => setVolumeHover(null)}
                            onMouseDown={(e) => {
                                const v = volumeAt(e.clientX);
                                if (v == null) return;
                                setVolume(v);
                                setVolumeHover(v);
                                setVolumeDragging(true);
                            }}
                            onMouseUp={() => setVolumeDragging(false)}
                        >
                            <div class="volume-fill" style={{ width: `${Math.max(0, volume.value) * 100}%` }} />
                            <div class="volume-thumb" style={{ left: `${Math.max(0, volume.value) * 100}%` }} />
                        </div>
                        {volumeHover != null && (
                            <span class="volume-preview dim">{Math.round(volumeHover * 100)}%</span>
                        )}
                    </div>

                    <div class="player-actions">
                        <button
                            type="button"
                            title={currentLiked.value ? "Unlike" : "Like"}
                            aria-label={currentLiked.value ? "Unlike" : "Like"}
                            class={currentLiked.value ? "button sand-icon-btn accent" : "button sand-icon-btn"}
                            onClick={() => void toggleCurrentLike()}
                        >
                            <Heart size={16} fill={currentLiked.value ? "currentColor" : "none"} />
                        </button>
                        <button
                            type="button"
                            title={showQueue.value ? "Hide up next" : "Up next"}
                            aria-label={showQueue.value ? "Hide up next" : "Up next"}
                            class={showQueue.value ? "button sand-icon-btn accent" : "button sand-icon-btn"}
                            onClick={() => { queueOpen.value = !queueOpen.value; }}
                        >
                            <ListMusic size={16} />
                        </button>
                        <button
                            type="button"
                            title={showLyrics ? "Hide lyrics" : "Lyrics"}
                            aria-label={showLyrics ? "Hide lyrics" : "Lyrics"}
                            class={showLyrics ? "button control-lyrics sand-icon-btn accent" : "button control-lyrics sand-icon-btn"}
                            onClick={() => setShowLyrics(!showLyrics)}
                        >
                            <MicVocal size={16} />
                        </button>
                        <button
                            type="button"
                            title="More player controls"
                            aria-label="More player controls"
                            class={moreOpen ? "button control-more sand-icon-btn accent" : "button control-more sand-icon-btn"}
                            onClick={() => setMoreOpen(!moreOpen)}
                        >
                            <Ellipsis size={18} />
                        </button>
                    </div>
                </div>

                {moreOpen && (
                    <div class="player-more-menu" role="dialog" aria-label="More player controls">
                        <div class="more-head">
                            <span>More controls</span>
                            <button type="button" class="button sand-icon-btn" title="Close more controls" aria-label="Close more controls" onClick={() => setMoreOpen(false)}>
                                <X size={16} />
                            </button>
                        </div>
                        <div class="more-volume">
                            <Volume2 size={18} />
                            <input
                                type="range"
                                min={0}
                                max={100}
                                value={Math.round(Math.max(0, volume.value) * 100)}
                                aria-label="Volume"
                                onInput={(e) => setVolume(Number((e.target as HTMLInputElement).value) / 100)}
                            />
                        </div>
                        <div class="more-actions">
                            <button
                                type="button"
                                title={shuffleEnabled.value ? "Shuffle on" : "Shuffle off"}
                                aria-label={shuffleEnabled.value ? "Shuffle on" : "Shuffle off"}
                                class={shuffleEnabled.value ? "button sand-icon-btn accent" : "button sand-icon-btn"}
                                onClick={() => setShuffle(!shuffleEnabled.value)}
                            >
                                <Shuffle size={18} />
                            </button>
                            <button
                                type="button"
                                title={repeatMode.value === "one" ? "Repeat one" : repeatMode.value === "all" ? "Repeat all" : "Repeat off"}
                                aria-label={repeatMode.value === "one" ? "Repeat one" : repeatMode.value === "all" ? "Repeat all" : "Repeat off"}
                                class={repeatMode.value !== "off" ? "button sand-icon-btn accent" : "button sand-icon-btn"}
                                onClick={() => cycleRepeat()}
                            >
                                <Repeat size={18} />
                            </button>
                            <button
                                type="button"
                                title={showLyrics ? "Hide lyrics" : "Lyrics"}
                                aria-label={showLyrics ? "Hide lyrics" : "Lyrics"}
                                class={showLyrics ? "button sand-icon-btn accent" : "button sand-icon-btn"}
                                onClick={() => { setShowLyrics(!showLyrics); setMoreOpen(false); }}
                            >
                                <MicVocal size={18} />
                            </button>
                            <a class="button variant-panel" href="/devices" onClick={() => setMoreOpen(false)}>
                                Devices
                            </a>
                        </div>
                    </div>
                )}

                {showQueue.value && (
                    <div class="queue-drawer">
                        <div class="queue-head">
                            <div class="sheet-tabs" role="group" aria-label="Player panel">
                                <button
                                    type="button"
                                    class="sheet-tab"
                                    aria-pressed={false}
                                    onClick={() => { queueOpen.value = false; setShowLyrics(true); }}
                                >
                                    <MicVocal size={16} /> Lyrics
                                </button>
                                <button type="button" class="sheet-tab" aria-pressed={true}>
                                    <ListMusic size={16} /> Up next
                                </button>
                            </div>
                            <span class="dim">{`${queueTracks.length} track${queueTracks.length == 1 ? "" : "s"}`}</span>
                            <button type="button" class="button sand-icon-btn" title="Close queue" aria-label="Close queue" onClick={() => { queueOpen.value = false; }}>
                                <X size={14} />
                            </button>
                        </div>
                        {queueTracks.length === 0 && (
                            <div class="queue-empty">Nothing queued — play an album to fill this up.</div>
                        )}
                        <div class="queue-list">
                            {queueTracks.map((t, i) => (
                                <button
                                    type="button"
                                    key={`${t.id}-${i}`}
                                    class={`queue-row${i === queueIndex.value ? " queue-row-active" : ""}`}
                                    onClick={() => playQueueIndex(i)}
                                >
                                    <span class="queue-num dim">{i + 1}</span>
                                    <span class="queue-info">
                                        <span class="queue-title-text">{t.title}</span>
                                        <span class="queue-artist-text">{t.artist}</span>
                                    </span>
                                    {i === queueIndex.value && <span class="dim">{formatTime(position.value)}</span>}
                                </button>
                            ))}
                            <button
                                type="button"
                                class={`queue-row queue-autoplay${autoplay.value ? " queue-row-active" : ""}`}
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
                )}
            </footer>
        </>
    );
}
