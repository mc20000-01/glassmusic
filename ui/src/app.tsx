/** Route table and page chrome. The shell is a fixed column: Topbar, an
 * optional sidebar, the routed page, and the PlayerBar pinned to the bottom.
 */
import { LocationProvider, Route, Router, useLocation } from "preact-iso";

import "./env.css";
import "./app.css";
import { Download, RefreshCw, WifiOff } from "lucide-preact";

import { HomePage } from "./pages/Home/Home";
import { NotFoundPage } from "./pages/NotFound/NotFound";
import { NotAllowedPage } from "./pages/NotAllowed/NotAllowed";
import { AuthPage } from "./pages/Auth/Auth";
import { ResetPage } from "./pages/Auth/Reset";
import { Topbar } from "./components/Topbar/Topbar";
import { LeftSidebar } from "./components/LeftSidebar/LeftSidebar";
import { UploadPage } from "./pages/Upload/Upload";
import { PlaylistsPage } from "./pages/Playlists/Playlists";
import { PlaylistPage } from "./pages/Playlists/Playlist";
import { SettingsPage } from "./pages/Settings/Settings";
import { DevicesPage } from "./pages/Devices/Devices";
import { AdminPage } from "./pages/Admin/Admin";
import { useEffect } from "preact/hooks";
import { allowed } from "./common/state";
import { authCheckDone, peekAuth } from "./common/auth";
import { loadPrefs } from "./common/prefs";
import { mobileChrome, tier } from "./common/responsive";
import { ArtistPage } from "./pages/Artist/Artist";
import { ArtistsPage } from "./pages/Artists/Artists";
import { SetPage } from "./pages/Set/Set";
import { PlayerBar } from "./components/PlayerBar/PlayerBar";
import { MobileDock } from "./components/MobileShell/MobileShell";
import { NowPlayingPanel } from "./components/Lyrics/NowPlayingPanel";
import { nowPlayingTab } from "./common/player";
import { SearchPage } from "./pages/Search/Search";
import { LikesPage } from "./pages/Likes/Likes";
import { DownloadsPage } from "./pages/Downloads/Downloads";
import { IdeasPage } from "./pages/Ideas/Ideas";
import { RewindPage } from "./pages/Rewind/Rewind";
import { FollowingPage } from "./pages/Following/Following";
import { VideosPage } from "./pages/Videos/Videos";
import { LyricsPage } from "./pages/Lyrics/Lyrics";
import { ListenersPage, ProfilePage } from "./pages/Profile/Profile";
import {
    activateUpdate, bootPlaybackSync, bootPwa, bootTauriShell, installPwa,
    pwaInstallAvailable, pwaUpdateReady,
} from "./common/integrations";
import { signal } from "@preact/signals";
import { SPA_SCOPE } from "./common/routeScope";
import { BaseLocationProvider, RUNTIME_BASE } from "./common/routerBase";

export function App() {
    // Leave server-owned paths (OAuth, /api, downloads, assets...) to the
    // browser: intercepting them makes the SPA show a false 404. Preview builds
    // at /prev/web/ (or the hosted /prev mirror) use a base-aware provider; the
    // live app at / keeps preact-iso's.
    if (RUNTIME_BASE) {
        return (
            <BaseLocationProvider scope={SPA_SCOPE}>
                <Main />
            </BaseLocationProvider>
        );
    }
    return (
        <LocationProvider scope={SPA_SCOPE}>
            <Main />
        </LocationProvider>
    )
}

const offline = signal(typeof navigator !== "undefined" && !navigator.onLine);

/** Small unobtrusive banners for PWA updates/install and offline state. */
function SystemBanners() {
    return (
        <div class="system-banners">
            {offline.value && (
                <div class="system-banner" role="status">
                    <WifiOff size={15} />
                    <span>Offline — cached music still plays.</span>
                </div>
            )}
            {pwaUpdateReady.value && (
                <div class="system-banner" role="status">
                    <RefreshCw size={15} />
                    <span>An update is ready.</span>
                    <button type="button" class="button sand-btn sand-btn--primary" onClick={activateUpdate}>Reload</button>
                </div>
            )}
            {pwaInstallAvailable.value && (
                <div class="system-banner" role="status">
                    <Download size={15} />
                    <span>Install glassmusic for offline use.</span>
                    <button type="button" class="button sand-btn sand-btn--secondary" onClick={installPwa}>Install</button>
                </div>
            )}
        </div>
    );
}

export function Main() {
    const loc = useLocation();

    let showTopbar: boolean = true;
    let showSidebar: boolean = true;

    const publicPage = loc.path == "/auth" || loc.path == "/forgot" ||
        loc.path == "/reset" || loc.path == "/reset/" || loc.path == "/not-allowed";

    if (publicPage)
        showTopbar = false,
        showSidebar = false;

    if (authCheckDone.value && peekAuth() == null && !publicPage)
        loc.route("/auth");

    useEffect(() => {
        loadPrefs();
        bootPwa();
        bootTauriShell();
        const startSync = () => {
            if (authCheckDone.value && peekAuth()) bootPlaybackSync();
        };
        startSync();
        const unsub = authCheckDone.subscribe(startSync);
        const goOnline = () => { offline.value = false; };
        const goOffline = () => { offline.value = true; };
        window.addEventListener("online", goOnline);
        window.addEventListener("offline", goOffline);
        return () => {
            unsub();
            window.removeEventListener("online", goOnline);
            window.removeEventListener("offline", goOffline);
        };
    }, []);

    useEffect(() => {
        return allowed.subscribe(a => {
            if (a == false && loc.path != "/not-allowed") {
                loc.route("/not-allowed");
            } else if (a && loc.path == "/not-allowed") {
                loc.route("/");
            }
        })
    }, [loc.path]);

    return (
        <div
            key="app"
            data-tier={tier.value}
            class={`container tier-${tier.value}${mobileChrome.value ? " mobile" : ""}${
                tier.value === "phone" && nowPlayingTab.value != null ? " sheet-open" : ""
            }${publicPage ? " public-shell" : ""}`}
        >
            <SystemBanners />
            {showTopbar && (
                <Topbar />
            )}
            <main class="container">
                {showSidebar && (
                    <LeftSidebar />
                )}
                <Router>
                    <Route path="/" component={HomePage} />
                    <Route path="/auth" component={AuthPage} />
                    <Route path="/forgot" component={ResetPage} />
                    <Route path="/reset" component={ResetPage} />
                    <Route path="/reset/" component={ResetPage} />
                    <Route path="/search" component={SearchPage} />
                    <Route path="/likes" component={LikesPage} />
                    <Route path="/offline" component={DownloadsPage} />
                    <Route path="/ideas" component={IdeasPage} />
                    <Route path="/rewind" component={RewindPage} />
                    <Route path="/following" component={FollowingPage} />
                    <Route path="/videos" component={VideosPage} />
                    <Route path="/lyrics" component={LyricsPage} />
                    <Route path="/listeners" component={ListenersPage} />
                    <Route path="/u/:username" component={ProfilePage} />
                    <Route path="/upload" component={UploadPage} />
                    <Route path="/artists" component={ArtistsPage} />
                    <Route path="/artist/:uuid" component={ArtistPage} />
                    <Route path="/set/:uuid" component={SetPage} />
                    <Route path="/playlists" component={PlaylistsPage} />
                    <Route path="/playlist/:id" component={PlaylistPage} />
                    <Route path="/settings" component={SettingsPage} />
                    <Route path="/devices" component={DevicesPage} />
                    <Route path="/admin" component={AdminPage} />
                    <Route path="/not-allowed" component={NotAllowedPage} />

                    <Route default component={NotFoundPage} />
                </Router>
                {showTopbar && <NowPlayingPanel />}
            </main>
            {showTopbar && <PlayerBar />}
            {showTopbar && tier.value === "phone" && loc.path !== "/lyrics" && <MobileDock />}
            {showTopbar && tier.value === "phone" && loc.path !== "/lyrics" &&
                nowPlayingTab.value != null && (
                    <div
                        class="now-playing-scrim"
                        aria-hidden="true"
                        onClick={() => { nowPlayingTab.value = null; }}
                    />
                )}
        </div>
    )
}
