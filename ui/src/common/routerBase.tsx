/** Base-path router provider for preview builds served under a subpath.
 *
 * preact-iso's LocationProvider has no base-path support: it reads
 * location.pathname directly and pushes raw hrefs. The production app is served
 * from "/" and keeps using preact-iso unchanged. The CI preview build at
 * /prev/web/ sets VITE_APP_BASE=/prev/web/ and uses this provider, which strips
 * the prefix from routes and adds it back on navigation while keeping the same
 * LocationHook contract preact-iso's Router reads from LocationProvider.ctx.
 */
import type { ComponentChildren, VNode } from "preact";
import { LocationProvider } from "preact-iso";
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";

export const UI_BASE = String(import.meta.env.VITE_APP_BASE || "/").replace(/\/+$/, "");

/** Hosted /prev[...] mirrors use the root bundle with an implicit /prev base.
 *  /prev/web is the same Tauri-port preview client (runtime base /prev/web) so
 *  it always gets the same fixed shell as root. */
function detectRuntimeBase(): string {
    if (UI_BASE) return UI_BASE;
    if (typeof location === "undefined") return "";
    const path = location.pathname.replace(/\/+$/, "");
    if (path === "/prev" || path === "/prev/web") return path;
    if (path.startsWith("/prev/web/")) return "/prev/web";
    if (path.startsWith("/prev/") && !path.startsWith("/prev/android")) return "/prev";
    return "";
}

export const RUNTIME_BASE = detectRuntimeBase();

function normalize(url: string): string {
    if (url.startsWith("/")) return url;
    return "/" + url;
}

function stripBase(raw: string): string {
    const url = normalize(raw);
    if (!RUNTIME_BASE) return url;
    if (url === RUNTIME_BASE) return "/";
    if (url.startsWith(RUNTIME_BASE + "/") || url.startsWith(RUNTIME_BASE + "?") || url.startsWith(RUNTIME_BASE + "#")) {
        return normalize(url.slice(RUNTIME_BASE.length));
    }
    return url;
}

function withBase(url: string): string {
    if (!RUNTIME_BASE) return url;
    if (url === RUNTIME_BASE || url.startsWith(RUNTIME_BASE + "/") || url.startsWith(RUNTIME_BASE + "?") || url.startsWith(RUNTIME_BASE + "#")) {
        return url;
    }
    return RUNTIME_BASE + normalize(url);
}

function inScope(scope: string | RegExp | undefined, href: string): boolean {
    if (!scope) return true;
    return typeof scope === "string" ? href.startsWith(scope) : scope.test(href);
}

type Props = { scope?: string | RegExp; children?: ComponentChildren };

export function BaseLocationProvider(props: Props): VNode {
    const [state, setState] = useState(() => ({
        url: stripBase(location.pathname + location.search),
        wasPush: false,
    }));
    const scopeRef = useRef(props.scope);
    scopeRef.current = props.scope;

    const navigate = useCallback((url: string, replace = false) => {
        const rel = stripBase(url);
        try {
            if (replace) history.replaceState(null, "", withBase(rel));
            else history.pushState(null, "", withBase(rel));
        } catch { /* history unavailable */ }
        setState({ url: rel, wasPush: !replace });
    }, []);

    useEffect(() => {
        const onClick = (event: MouseEvent) => {
            if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button !== 0) return;
            const path = event.composedPath ? event.composedPath() : [];
            const link = path.find(
                (el): el is HTMLAnchorElement => el instanceof HTMLAnchorElement && Boolean(el.href),
            );
            const href = link?.getAttribute("href");
            if (!link || !href) return;
            if (link.origin !== location.origin || /^#/.test(href)) return;
            if (!/^(_?self)?$/i.test(link.target)) return;
            if (link.download || !inScope(scopeRef.current, href)) return;
            event.preventDefault();
            navigate(link.href.replace(location.origin, ""));
        };
        const onPop = () => {
            setState({ url: stripBase(location.pathname + location.search), wasPush: false });
        };
        addEventListener("click", onClick);
        addEventListener("popstate", onPop);
        return () => {
            removeEventListener("click", onClick);
            removeEventListener("popstate", onPop);
        };
    }, [navigate]);

    const value = useMemo(() => {
        const u = new URL(state.url, location.origin);
        const path = u.pathname.replace(/\/+$/g, "") || "/";
        return {
            url: state.url,
            path,
            query: Object.fromEntries(u.searchParams),
            route: (url: string, replace?: boolean) => navigate(url, replace),
            back: () => history.back(),
            forward: () => history.forward(),
            wasPush: state.wasPush,
        };
    }, [state, navigate]);

    return <LocationProvider.ctx.Provider value={value}>{props.children}</LocationProvider.ctx.Provider>;
}
