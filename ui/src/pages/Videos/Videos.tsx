/** Videos: music videos cached on the server.
 *
 *  Playback uses a plain HTML <video> pointing at the authenticated
 *  /video-cache/<vid>.mp4 endpoint (no YouTube iframe). Opening a video pauses
 *  the music player and closing it restores music only if it was playing.
 */
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import {
    ChevronLeft, CircleAlert, Film, LoaderCircle, Play, RefreshCw,
} from "lucide-preact";
import { API, fallbackCover } from "../../common/net/api";
import type { VideoInfo } from "../../common/net/types";
import { duckForVideo, unduckFromVideo } from "../../common/player";
import { CoverArt } from "../../components/Library/CoverArt";
import { EmptyState } from "../../components/EmptyState/EmptyState";

import "./style.css";

function parseStart(value: string | undefined): number {
    const seconds = Number(value);
    return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}

function formatExpiry(expires: number): string {
    const remaining = expires - Date.now() / 1000;
    if (!Number.isFinite(remaining) || remaining <= 0) return "soon";
    const minutes = Math.max(1, Math.ceil(remaining / 60));
    if (minutes >= 60) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
    return `${minutes}m`;
}

function statusLabel(video: VideoInfo): string {
    if (video.state === "na") return "No music video found yet";
    if (video.state === "preparing") return "Preparing video…";
    if (video.state === "missing") return "Not saved yet — open to prepare";
    return `Expires in ${formatExpiry(video.expires)}`;
}

function videoTitle(video: VideoInfo | null, fallback: string): string {
    return video?.title?.trim() || fallback;
}

export function VideosPage() {
    const loc = useLocation();
    const ytId = String(loc.query.play ?? "").trim();
    const start = parseStart(loc.query.start);

    if (ytId) {
        return (
            <VideoPlayer
                key={ytId}
                ytId={ytId}
                startSeconds={start}
                onClose={() => loc.route("/videos", true)}
            />
        );
    }
    return <VideosList onPlay={(id) => loc.route(`/videos?play=${encodeURIComponent(id)}`)} />;
}

function VideosList(props: { onPlay: (ytId: string) => void }) {
    const [videos, setVideos] = useState<VideoInfo[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await API.videos();
            setVideos(result.videos);
        } catch (e) {
            setVideos(prev => prev ?? []);
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void load(); }, [load]);

    return (
        <main class="content-videos videos-page">
            <div class="container">
                <div class="container videos-head">
                    <span class="videos-head-icon" aria-hidden="true"><Film size={20} /></span>
                    <div class="container videos-head-copy">
                        <h2>Videos</h2>
                        <span class="sand-text dim">Music videos saved with your requests.</span>
                    </div>
                    <button
                        type="button"
                        class="button sand-btn sand-btn--secondary"
                        disabled={loading}
                        onClick={() => void load()}
                        aria-label="Refresh videos"
                    >
                        <RefreshCw size={15} /> Refresh
                    </button>
                </div>

                {error && <span class="sand-text error status-line" role="alert">{error}</span>}

                {videos == null ? (
                    <span class="sand-text dim">Loading videos…</span>
                ) : videos.length === 0 ? (
                    <EmptyState
                        icon={<Film size={22} />}
                        title="No videos yet"
                        body="Import a YouTube link, then its music video appears here alongside the song."
                        actionLabel="Refresh"
                        onAction={() => void load()}
                        class="videos-empty"
                    />
                ) : (
                    <div class="videos-list">
                        {videos.map(video => (
                            <article class="videos-row" key={video.yt_id}>
                                <CoverArt
                                    src={video.track_id != null
                                        ? API.getTrackCoverUrl(String(video.track_id))
                                        : fallbackCover(video.title || video.yt_id, "track")}
                                    name={video.title || video.yt_id}
                                    kind="track"
                                    size={56}
                                    lazy
                                    class="videos-cover"
                                />
                                <div class="videos-row-copy">
                                    <span class="videos-row-title">{videoTitle(video, video.yt_id)}</span>
                                    <span class="sand-text dim videos-row-artist clip">
                                        {video.artist?.trim() || "Saved on this server"}
                                    </span>
                                    <span class="sand-text dim videos-row-meta">{statusLabel(video)}</span>
                                </div>
                                <button
                                    type="button"
                                    class="button sand-btn sand-btn--primary videos-play"
                                    onClick={() => props.onPlay(video.yt_id)}
                                    title={`Play ${videoTitle(video, video.yt_id)}`}
                                    aria-label={`Play ${videoTitle(video, video.yt_id)}`}
                                >
                                    <Play size={15} /> {video.state === "na" ? "Retry" : "Play"}
                                </button>
                            </article>
                        ))}
                    </div>
                )}
            </div>
        </main>
    );
}

function VideoPlayer(props: {
    ytId: string;
    startSeconds: number;
    onClose: () => void;
}) {
    const [info, setInfo] = useState<VideoInfo | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [videoError, setVideoError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const seekedRef = useRef(false);
    const duckRef = useRef<{ wasPlaying: boolean } | null>(null);

    // Music yields to the video while this view is mounted.
    useEffect(() => {
        duckRef.current = duckForVideo();
        return () => {
            const state = duckRef.current;
            duckRef.current = null;
            if (state) unduckFromVideo(state.wasPlaying);
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        let timer: number | undefined;
        setInfo(null);
        setError(null);
        setVideoError(null);
        seekedRef.current = false;

        const poll = async () => {
            try {
                const result = await API.video(props.ytId, true);
                if (cancelled) return;
                setInfo(result);
                if (result.state === "ready" || result.state === "na") return;
            } catch (e) {
                if (cancelled) return;
                setError(e instanceof Error ? e.message : String(e));
                return;
            }
            if (!cancelled) {
                timer = window.setTimeout(() => { void poll(); }, 1500);
            }
        };
        void poll();
        return () => {
            cancelled = true;
            if (timer !== undefined) window.clearTimeout(timer);
        };
    }, [props.ytId, attempt]);

    const title = videoTitle(info, props.ytId);
    const ready = info?.state === "ready";
    const streamUrl = ready ? API.videoStreamUrl(info.yt_id || props.ytId) : "";

    function retry() {
        setAttempt(n => n + 1);
    }

    return (
        <main class="content-videos videos-page">
            <div class="container">
                <div class="container videos-player-head">
                    <button
                        type="button"
                        class="button sand-btn sand-btn--secondary videos-back"
                        onClick={props.onClose}
                    >
                        <ChevronLeft size={16} /> Back
                    </button>
                    <div class="container videos-player-copy">
                        <h2>{title}</h2>
                        {!!info?.artist?.trim() && (
                            <span class="sand-text dim clip">{info.artist}</span>
                        )}
                    </div>
                </div>

                {error && (
                    <div class="container videos-status-card videos-error-card" role="alert">
                        <CircleAlert size={22} aria-hidden="true" />
                        <div class="container videos-status-copy">
                            <strong>Couldn’t load this video</strong>
                            <span class="sand-text dim">{error}</span>
                        </div>
                        <button type="button" class="button sand-btn sand-btn--secondary" onClick={retry}>
                            <RefreshCw size={15} /> Retry
                        </button>
                    </div>
                )}

                {!error && info?.state === "na" && (
                    <div class="container videos-status-card">
                        <CircleAlert size={22} aria-hidden="true" />
                        <div class="container videos-status-copy">
                            <strong>No music video found yet</strong>
                            <span class="sand-text dim">
                                No close match for this song was found yet. Try again later, or ask an admin to attach a music video.
                            </span>
                            {info.reason && <span class="sand-text dim videos-reason">{info.reason}</span>}
                        </div>
                        <button type="button" class="button sand-btn sand-btn--secondary" onClick={retry}>
                            <RefreshCw size={15} /> Try again
                        </button>
                    </div>
                )}

                {!error && ready && (
                    <>
                        {videoError && (
                            <div class="container videos-status-card videos-error-card" role="alert">
                                <CircleAlert size={22} aria-hidden="true" />
                                <div class="container videos-status-copy">
                                    <strong>Couldn’t play this video</strong>
                                    <span class="sand-text dim">{videoError}</span>
                                </div>
                                <button type="button" class="button sand-btn sand-btn--secondary" onClick={retry}>
                                    <RefreshCw size={15} /> Try again
                                </button>
                            </div>
                        )}
                        <div class="videos-stage">
                            <video
                                class="videos-video"
                                controls
                                playsInline
                                preload="metadata"
                                src={streamUrl}
                                onLoadedMetadata={(event) => {
                                    const el = event.currentTarget;
                                    if (seekedRef.current || props.startSeconds <= 0) return;
                                    seekedRef.current = true;
                                    let target = props.startSeconds;
                                    if (Number.isFinite(el.duration) && el.duration > 0) {
                                        target = Math.min(target, Math.max(0, el.duration - 0.25));
                                    }
                                    el.currentTime = Math.max(0, target);
                                }}
                                onError={() => {
                                    setVideoError("The video stream failed or may have expired.");
                                }}
                            />
                        </div>
                        <p class="sand-text dim videos-note">
                            Audio follows the video; your music resumes where you left it when you go back.
                        </p>
                    </>
                )}

                {!error && info && !ready && info.state !== "na" && (
                    <div class="container videos-status-card" role="status">
                        <LoaderCircle size={22} class="videos-spin" aria-hidden="true" />
                        <div class="container videos-status-copy">
                            <strong>
                                {info.state === "preparing" ? "Preparing video…" : "Looking for this video…"}
                            </strong>
                            <span class="sand-text dim">
                                {info.state === "preparing"
                                    ? "Saving the video for playback. This can take a moment."
                                    : "Checking whether a music video is available."}
                            </span>
                        </div>
                    </div>
                )}

                {!error && info == null && (
                    <div class="container videos-status-card" role="status">
                        <LoaderCircle size={22} class="videos-spin" aria-hidden="true" />
                        <div class="container videos-status-copy">
                            <strong>Looking for this video…</strong>
                            <span class="sand-text dim">Checking whether a music video is available.</span>
                        </div>
                    </div>
                )}
            </div>
        </main>
    );
}
