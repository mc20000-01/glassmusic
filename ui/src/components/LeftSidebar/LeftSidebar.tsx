/** Sidebar with library shortcuts and account links. Desktop keeps a
 *  collapsible rail; phones get a slide-in drawer opened from the top bar.
 *  Rebuilt on sandUI primitives (no flufi wrappers).
 */
import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";
import { useLocation } from "preact-iso";
import { signal, type Signal } from "@preact/signals";
import "./style.css";
import { mobileChrome, tier } from "../../common/responsive";
import {
    Download, Film, Heart, Home, ListMusic, MessageCircle, MonitorSmartphone,
    PanelLeftClose, PanelLeftOpen, Radio, Search, Settings, ShieldCheck, Sparkles,
    Upload, UserRound, X,
} from "lucide-preact";
import { LeftSidebarDesktopClosedContent, LeftSidebarDesktopOpenedContent } from "./Desktop";
import { NavLink } from "./NavLink";
import { currentUser } from "../../common/auth";
import { addClass } from "flufi-ui/common";

const leftSidebarOpen: Signal<boolean> = signal(true);
const leftSidebarMobileOpen: Signal<boolean> = signal(false);

export function toggleMobileSidebar() {
    leftSidebarMobileOpen.value = !leftSidebarMobileOpen.value;
}

function closeMobileSidebar() {
    leftSidebarMobileOpen.value = false;
}

export function LeftSidebar() {
    const loc = useLocation();
    const open = mobileChrome.value ? leftSidebarMobileOpen.value : leftSidebarOpen.value;

    useEffect(() => { closeMobileSidebar(); }, [loc.path]);

    useEffect(() => {
        if (tier.value === "compact") leftSidebarOpen.value = false;
    }, [tier.value]);

    useEffect(() => {
        if (!mobileChrome.value || !leftSidebarMobileOpen.value) return;
        const drawer = document.querySelector<HTMLElement>("#left-sidebar .mobile-drawer");
        const trigger = document.querySelector<HTMLElement>('[title="Open menu"]');
        const previous = document.activeElement as HTMLElement | null;
        const background = ["#topbar", "#player-bar", "#mobile-dock", 'main[class^="content-"]']
            .map(selector => document.querySelector<HTMLElement>(selector))
            .filter((el): el is HTMLElement => el != null);
        trigger?.setAttribute("aria-expanded", "true");
        background.forEach(el => el.setAttribute("inert", ""));

        const focusables = () => Array.from(drawer?.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), ' +
            'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []).filter(el => el.getClientRects().length > 0);

        const first = focusables()[0];
        first?.focus();

        function onKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                event.preventDefault();
                closeMobileSidebar();
                return;
            }
            if (event.key !== "Tab") return;
            const items = focusables();
            if (items.length === 0) return;
            const firstItem = items[0];
            const lastItem = items[items.length - 1];
            if (event.shiftKey && document.activeElement === firstItem) {
                event.preventDefault();
                lastItem.focus();
            } else if (!event.shiftKey && document.activeElement === lastItem) {
                event.preventDefault();
                firstItem.focus();
            }
        }

        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("keydown", onKeyDown);
            background.forEach(el => el.removeAttribute("inert"));
            trigger?.setAttribute("aria-expanded", "false");
            previous?.focus?.();
        };
    }, [mobileChrome.value, leftSidebarMobileOpen.value]);

    return (
        <>
            <div
                id="left-sidebar"
                class={addClass(
                    open && "open",
                    mobileChrome.value ? "mobile" : "desktop"
                )}
            >
                {mobileChrome.value ? (
                    <MobileContent />
                ) : (
                    <DesktopContent />
                )}
            </div>
            {mobileChrome.value && leftSidebarMobileOpen.value && (
                <div class="mobile-sidebar-scrim" aria-hidden="true" onClick={closeMobileSidebar} />
            )}
        </>
    );
}

function DesktopContent() {
    return (
        <div class={addClass("desktop", leftSidebarOpen.value && "open")}>
            <button
                type="button"
                class="openclose sand-icon-btn"
                title={leftSidebarOpen.value ? "Collapse sidebar" : "Expand sidebar"}
                aria-label={leftSidebarOpen.value ? "Collapse sidebar" : "Expand sidebar"}
                aria-expanded={leftSidebarOpen.value}
                onClick={() => leftSidebarOpen.value = !leftSidebarOpen.value}
            >
                {leftSidebarOpen.value ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
            </button>
            <LeftSidebarDesktopOpenedContent />
            <LeftSidebarDesktopClosedContent />
        </div>
    );
}

function MobileContent() {
    return (
        <div
            class="mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
        >
            <div class="drawer-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span class="mini-header">glassmusic</span>
                <button type="button" class="sand-icon-btn" title="Close menu" aria-label="Close menu" onClick={closeMobileSidebar}>
                    <X size={18} />
                </button>
            </div>

            <span class="mini-header dim">Library</span>
            <MobileLink href="/" icon={<Home size={18} />}>Home</MobileLink>
            <MobileLink href="/search" icon={<Search size={18} />}>Search</MobileLink>
            <MobileLink href="/likes" icon={<Heart size={18} />}>Liked songs</MobileLink>
            <MobileLink href="/artists" icon={<UserRound size={18} />}>Artists</MobileLink>
            <MobileLink href="/playlists" icon={<ListMusic size={18} />}>Playlists</MobileLink>
            <MobileLink href="/offline" icon={<Download size={18} />}>Downloads</MobileLink>
            <MobileLink href="/upload" icon={<Upload size={18} />}>Add music</MobileLink>
            <MobileLink href="/ideas" icon={<MessageCircle size={18} />}>Ideas</MobileLink>
            <MobileLink href="/rewind" icon={<Sparkles size={18} />}>Rewind</MobileLink>
            <MobileLink href="/following" icon={<Radio size={18} />}>Following</MobileLink>
            <MobileLink href="/videos" icon={<Film size={18} />}>Videos</MobileLink>

            <span class="mini-header dim">Account</span>
            <MobileLink href="/settings" icon={<Settings size={18} />}>Settings</MobileLink>
            <MobileLink href="/devices" icon={<MonitorSmartphone size={18} />}>Devices</MobileLink>
            {currentUser.value?.is_admin && (
                <MobileLink href="/admin" icon={<ShieldCheck size={18} />}>Admin</MobileLink>
            )}
        </div>
    );
}

function MobileLink(props: { href: string; icon: ComponentChildren; children: ComponentChildren }) {
    return (
        <NavLink href={props.href} class="drawer-link" icon={props.icon} onClick={closeMobileSidebar}>
            <span>{props.children}</span>
        </NavLink>
    );
}
