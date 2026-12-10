/** Top bar: brand, search and navigation on one row at every width.
 *  Rebuilt on sandUI primitives (no flufi wrappers).
 */
import { Home, LogOut, Menu, Music2, Plus } from "lucide-preact";
import { mobileChrome } from "../../common/responsive";
import { SearchBar } from "../SearchBar/SearchBar";
import { currentUser, logout } from "../../common/auth";
import { toggleMobileSidebar } from "../LeftSidebar/LeftSidebar";

import "./style.css";

export function Topbar() {
    return (
        <header id="topbar" class="topbar sand-topbar">
            <div class="topbar-middle middle">
                <a href="/" class="brand-link icon-tip" title="glassmusic home">
                    <span class="brand-mark"><Music2 size={18} /></span>
                    <span class="logo text">glassmusic</span>
                    <span class="sr-only">glassmusic home</span>
                </a>
                {mobileChrome.value && (
                    <button
                        type="button"
                        title="Open menu"
                        aria-label="Open menu"
                        aria-haspopup="dialog"
                        aria-controls="left-sidebar"
                        class="button sand-icon-btn"
                        onClick={toggleMobileSidebar}
                    >
                        <Menu size={20} />
                    </button>
                )}
                {!mobileChrome.value && (
                    <a href="/" class="button sand-icon-btn icon-tip" title="Home" aria-label="Home">
                        <Home size={20} />
                        <span class="sr-only">Home</span>
                    </a>
                )}
                <SearchBar />
                <a href="/upload" class="button sand-icon-btn icon-tip" title="Add music" aria-label="Add music">
                    <Plus size={20} />
                    <span class="sr-only">Add music</span>
                </a>
                {currentUser.value && (
                    <span class="user-pill" title={currentUser.value.username}>
                        <span class="user-avatar" aria-hidden="true">
                            {currentUser.value.username.slice(0, 1).toUpperCase()}
                        </span>
                        <span class="user">{currentUser.value.username}</span>
                    </span>
                )}
                <button
                    type="button"
                    class="button sand-icon-btn icon-tip"
                    title="Log out"
                    aria-label="Log out"
                    onClick={async () => {
                        await logout();
                        window.location.href = "/auth";
                    }}
                >
                    <LogOut size={18} />
                </button>
            </div>
        </header>
    );
}
