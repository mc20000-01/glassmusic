/** Sidebar navigation link.
 *
 *  A plain anchor (not a `<button>`) because these navigate; `aria-current`
 *  marks the active route for pointer, keyboard and screen-reader users. The
 *  icon-only rail still needs a name, so `<span class="sr-only">` covers it. */
import type { ComponentChildren } from "preact";
import { useLocation } from "preact-iso";

function normalise(path: string): string {
    return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

export function isCurrent(path: string, current: string): boolean {
    const here = normalise(current || "/");
    const target = normalise(path);
    if (target === "/") return here === "/";
    return here === target || here.startsWith(target + "/");
}

export function NavLink(props: {
    href: string;
    icon: ComponentChildren;
    children?: ComponentChildren;
    class?: string;
    onClick?: (event: MouseEvent) => void;
}) {
    const loc = useLocation();
    const active = isCurrent(props.href, loc.path);
    return (
        <a
            href={props.href}
            class={props.class}
            aria-current={active ? "page" : undefined}
            onClick={props.onClick}
        >
            {props.icon}
            {props.children}
        </a>
    );
}
