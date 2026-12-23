/** Forked sandUI component kit for the glassmusic SPA.
 *
 * This module is the app's `flufi-ui/components`: it keeps flufi's behaviour
 * (signals, async loading, context menus, popouts) but stamps sandUI's
 * component classes onto every visual control so the forked stylesheet in
 * `./styles.css` decides how they look. Behaviour-first wrappers mean none of
 * the music pages had to be rewritten or lose functionality.
 */
import { h } from "preact";
import * as flufi from "flufi-ui";

type Props = Record<string, any> & { class?: string; variant?: string };

/** Keep key/ref/children and every app-specific prop, replace only `class`. */
function fork(component: any, extra: (props: Props) => string) {
    return (props: Props) => h(component, {
        ...props,
        class: [props.class, extra(props)].filter(Boolean).join(" "),
    }, props.children);
}

const none = () => "";

const buttonVariant = (p: Props): string => {
    const variant = String(p.variant ?? "filled");
    // `accent-subtle` is a *selected* state in glassmusic (palette cards, icon
    // choices). Filling it with the accent made the label accent-on-accent, so
    // keep it tonal instead: faint accent surface, accent rim, readable ink.
    if (variant === "accent") return "sand-btn sand-btn--primary";
    if (variant === "accent-subtle") return "sand-btn sand-btn--subtle";
    if (variant === "danger" || variant === "danger-subtle")
        return "sand-btn sand-btn--danger";
    if (variant === "always-transparent") return "sand-btn sand-btn--ghost";
    if (variant === "panel") return "sand-btn sand-btn--secondary";
    return "sand-btn sand-btn--secondary";
};

const card = (p: Props): string => (p.box ? "sand-card" : "");

/* Layout ------------------------------------------------------------------ */
export const Container = fork(flufi.Container, card);
export const MainContainer = fork(flufi.MainContainer, none);
export const HeaderContainer = fork(flufi.HeaderContainer, none);
export const FooterContainer = fork(flufi.FooterContainer, none);
export const Content = fork(flufi.Content, () => "sand-container-content");
export const WrapList = fork(flufi.WrapList, () => "sand-wrap-list");

/* Typography ---------------------------------------------------------------- */
export const Text = fork(flufi.Text, () => "sand-text");
export const Header1 = fork(flufi.Header1, () => "sand-title sand-title--xl");
export const Header2 = fork(flufi.Header2, () => "sand-title sand-title--lg");
export const Header3 = fork(flufi.Header3, () => "sand-title sand-title--md");
export const MiniHeader = fork(flufi.MiniHeader, () => "sand-title sand-title--sm");

/* Buttons and links --------------------------------------------------------
 * Rendered directly so accessibility props (`aria-label`, `aria-current`,
 * `aria-expanded`, `aria-pressed`, `type`) survive; flufi's controls only
 * forward a fixed allow-list and silently drop them. The markup stays the
 * same: `button`/`a` with `.button` + a sandUI variant class. */
function buttonRest(props: Props) {
    const { variant, buttonClass, extraPadding, noPadding, centered, class: cls, children, type, href, ...rest } = props;
    return { rest, cls, children };
}

function buttonClass(props: Props, cls?: string): string {
    return ["button", cls, buttonVariant(props)].filter(Boolean).join(" ");
}

function SandButton(props: Props) {
    const { rest, cls, children } = buttonRest(props);
    return h("button", {
        ...rest,
        type: props.type ?? "button",
        class: buttonClass(props, cls),
    }, children);
}

function SandLink(props: Props) {
    const { rest, cls, children } = buttonRest(props);
    return h("a", {
        ...rest,
        href: props.href,
        class: buttonClass(props, cls),
    }, children);
}

export const Button = SandButton;
export const TextButton = SandButton;
export const IconButton = SandButton;
export const TextIconButton = SandButton;
export const LinkButton = SandLink;
export const TextLinkButton = SandLink;
export const IconLinkButton = SandLink;
export const TextIconLinkButton = SandLink;

/* Inputs ------------------------------------------------------------------- */
export const Input = fork(flufi.Input, () => "sand-input");
export const Textarea = fork(flufi.Textarea, () => "sand-textarea");
export const SelectBox = fork(flufi.SelectBox, () => "sand-select");
export const Slider = fork(flufi.Slider, () => "sand-range");
export const TagListInput = fork(flufi.TagListInput, () => "sand-tag-input");
export const Image = fork(flufi.Image, () => "sand-image");
export const Loading = fork(flufi.Loading, () => "sand-loading");

/** flufi renders the caption as a sibling `<span>`, so its inputs have no
 *  accessible name. A wrapping `<label>` gives every field an implicit name
 *  (and click-to-focus) without threading generated ids through call sites. */
export function FormalInput(props: Props) {
    return h(
        "label",
        { class: ["container formal-input sand-field", props.class].filter(Boolean).join(" ") },
        h("span", { class: "label" }, props.label),
        props.children,
    );
}

/* Composite surfaces ------------------------------------------------------- */
export const Tabs = fork(flufi.Tabs, () => "sand-tabs");
export const PopoutContainer = fork(flufi.PopoutContainer, () => "sand-popout");
export const Table = fork(flufi.Table, () => "sand-table");
export const TableHead = fork(flufi.TableHead, () => "sand-table-head");
export const TableBody = fork(flufi.TableBody, () => "sand-table-body");
export const TableRow = fork(flufi.TableRow, () => "sand-table-row");
export const TableCell = fork(flufi.TableCell, () => "sand-table-cell");

/** Kept so typed call sites keep compiling against the forked module. */
export type { LinkButtonProps, ButtonProps, ButtonVariant, ContainerProps } from "flufi-ui";

/* Behaviour-only exports stay byte-for-byte flufi: wrapping these would break
 * their signal/branch contracts. */
export const {
    Branch,
    Case,
    Then,
    Else,
    If,
    Switch,
    TagList,
    DotSeparator,
    Separator,
    openContextMenu,
    closeContextMenu,
} = flufi;
