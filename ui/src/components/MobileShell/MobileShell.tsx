/** Phone shell: a compact mini player above a five-slot bottom tab bar.
 *
 * The full PlayerBar stays mounted at this tier (it owns Media Session and the
 * keyboard shortcuts) but its pixels belong to this dock. Tapping the mini
 * player opens the now-playing panel, which becomes a bottom sheet on phones.
 */
import { useLocation } from "preact-iso";
import { Home, ListMusic, Menu, Pause, Play, Search, SkipForward, UserRound } from "lucide-preact";
import {
    currentId,
    duration,
    isPlaying,
    nowPlaying,
    nowPlayingTab,
    playNext,
    position,
    togglePlay,
} from "../../common/player";
import { API } from "../../common/net/api";
import { CoverArt } from "../Library/CoverArt";
import { toggleMobileSidebar } from "../LeftSidebar/LeftSidebar";

import "./style.css";

const TABS = [
    { href: "/", label: "Home", icon: Home },
    { href: "/search", label: "Search", icon: Search },
    { href: "/artists", label: "Artists", icon: UserRound },
    { href: "/playlists", label: "Playlists", icon: ListMusic },
] as const;

/** A detail route keeps its parent tab lit. */
function isCurrent(path: string, href: string): boolean {
    if (href === "/") return path === "/";
    return path === href || path.startsWith(`${href}/`) ||
        (href === "/artists" && path.startsWith("/artist/")) ||
        (href === "/playlists" && path.startsWith("/playlist/"));
}

function openNowPlaying() {
    if (nowPlayingTab.value == null) nowPlayingTab.value = "lyrics";
}

export function MobileDock() {
    return (
        <div class="mobile-dock" id="mobile-dock">
            <MiniPlayer />
            <MobileTabBar />
        </div>
    );
}

export function MiniPlayer() {
    const track = nowPlaying.value;
    if (!track) return null;

    const pct = duration.value > 0
        ? Math.min(100, Math.max(0, (position.value / duration.value) * 100))
        : 0;
    const coverSrc = API.getTrackCoverUrl(String(currentId.value ?? track.id));

    return (
        <div class="mini-player" role="region" aria-label="Now playing">
            <div class="mini-progress" aria-hidden="true">
                <span style={{ width: `${pct}%` }} />
            </div>
            <button
                type="button"
                class="mini-open"
                aria-label={`Open now playing: ${track.title} by ${track.artist}`}
                aria-expanded={nowPlayingTab.value != null}
                aria-controls="now-playing-panel"
                onClick={openNowPlaying}
            >
                <CoverArt class="mini-art" src={coverSrc} name={track.title} kind="track" alt="" />
                <span class="mini-meta">
                    <span class="mini-title">{track.title}</span>
                    <span class="mini-artist">{track.artist}</span>
                </span>
            </button>
            <button
                type="button"
                class="button sand-icon-btn mini-btn"
                title={isPlaying.value ? "Pause" : "Play"}
                aria-label={isPlaying.value ? "Pause" : "Play"}
                onClick={togglePlay}
            >
                {isPlaying.value ? <Pause size={20} /> : <Play size={20} />}
            </button>
            <button
                type="button"
                class="button sand-icon-btn mini-btn"
                title="Next"
                aria-label="Next"
                onClick={() => playNext()}
            >
                <SkipForward size={20} />
            </button>
        </div>
    );
}

export function MobileTabBar() {
    const loc = useLocation();

    return (
        <nav class="mobile-tabbar" aria-label="Primary">
            {TABS.map(({ href, label, icon: Icon }) => {
                const current = isCurrent(loc.path, href);
                return (
                    <a
                        key={href}
                        href={href}
                        class="mobile-tab"
                        aria-current={current ? "page" : undefined}
                    >
                        <Icon size={20} aria-hidden="true" />
                        <span>{label}</span>
                    </a>
                );
            })}
            <button
                type="button"
                class="mobile-tab"
                title="More"
                aria-label="More navigation"
                aria-haspopup="dialog"
                aria-controls="left-sidebar"
                onClick={toggleMobileSidebar}
            >
                <Menu size={20} aria-hidden="true" />
                <span>More</span>
            </button>
        </nav>
    );
}
