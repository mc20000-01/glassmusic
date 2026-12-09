/** Device pairing: mint a one-time code, list the account's devices and
 *  long-lived tokens, and let the user promote, rename or forget them.
 *  Rebuilt on native sandUI primitives.
 */
import { useEffect, useState, useRef } from "preact/hooks";
import { Check, Circle, Copy, KeyRound, MonitorSmartphone, RefreshCw, Trash2, X } from "lucide-preact";
import { API } from "../../common/net/api";
import { EmptyState } from "../../components/EmptyState/EmptyState";

import "./style.css";

function when(ts?: number | null): { label: string; title: string } {
    if (!ts) return { label: "—", title: "never seen" };
    const now = Date.now() / 1000;
    const diff = now - ts;
    const date = new Date(ts * 1000);
    const title = date.toLocaleString();
    if (diff < 90) return { label: "just now", title };
    if (diff < 3600) return { label: `${Math.round(diff / 60)} min ago`, title };
    if (diff < 86400) return { label: `${Math.round(diff / 3600)} h ago`, title };
    if (diff < 7 * 86400) return { label: `${Math.round(diff / 86400)} d ago`, title };
    return { label: date.toLocaleDateString(), title };
}

function countdown(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
}

function deviceLabel(ua?: string | null): string {
    const u = (ua || "").toLowerCase();
    if (u.includes("iphone") || u.includes("ipad")) return "iOS";
    if (u.includes("android")) return "Android";
    if (u.includes("windows")) return "Windows";
    if (u.includes("macintosh") || u.includes("mac os")) return "Mac";
    if (u.includes("linux")) return "Linux";
    if (u.includes("chromebook") || u.includes("cros")) return "ChromeOS";
    return "Device";
}

function btn(variant: "accent" | "panel" | "danger" = "panel", extra = ""): string {
    const map = { accent: "sand-btn--primary", panel: "sand-btn--secondary", danger: "sand-btn--danger" } as const;
    return ["button", "sand-btn", map[variant], extra].filter(Boolean).join(" ");
}

export function DevicesPage() {
    const [code, setCode] = useState<{ code: string; expires: number; hint?: string } | null>(null);
    const [devices, setDevices] = useState<any[] | null>(null);
    const [tokens, setTokens] = useState<any[] | null>(null);
    const [, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [now, setNow] = useState(() => Date.now());
    const [activating, setActivating] = useState<number | null>(null);
    const [renaming, setRenaming] = useState<number | null>(null);
    const renameInput = useRef<HTMLInputElement>(null);

    function dedupe(list: any[]): any[] {
        const seen = new Set<string>();
        return list.filter(d => {
            const key = d.device_hash || String(d.id);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }

    function load() {
        setLoading(true);
        setError(null);
        Promise.all([
            API.devices().then(d => setDevices(dedupe(d.devices ?? []))),
            API.deviceTokens().then(d => setTokens(d.tokens ?? [])),
        ])
            .catch(e => {
                setError(e instanceof Error ? e.message : String(e));
                setDevices(d => d ?? []);
                setTokens(t => t ?? []);
            })
            .finally(() => setLoading(false));
    }
    useEffect(load, []);

    useEffect(() => {
        const timer = setInterval(load, 10000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        if (!code) return;
        setNow(Date.now());
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [code]);

    const remaining = code ? Math.max(0, Math.round(code.expires - now / 1000)) : 0;
    const expired = code != null && remaining <= 0;

    async function act(fn: () => Promise<unknown>) {
        setError(null);
        try { await fn(); load(); }
        catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    }

    function confirmAct(message: string, fn: () => Promise<unknown>) {
        if (window.confirm(message)) act(fn);
    }

    async function copyCode() {
        if (!code) return;
        try {
            await navigator.clipboard.writeText(code.code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch { /* clipboard may be denied */ }
    }

    async function renameDevice(id: number) {
        const input = renameInput.current;
        if (!input) return;
        const name = input.value.trim();
        if (!name) return;
        setRenaming(id);
        try {
            await API.renameDevice(id, name);
            input.value = "";
            setRenaming(null);
            load();
        } catch (e) {
            setRenaming(null);
            setError(e instanceof Error ? e.message : String(e));
        }
    }

    async function forgetDevice(id: number) {
        if (!window.confirm("Forget this device? It will need to be paired again.")) return;
        try {
            await API.forgetDevice(id);
            load();
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }

    async function activateDevice(id: number) {
        setActivating(id);
        try {
            await API.activateDevice(id);
            setActivating(null);
            load();
        } catch (e) {
            setActivating(null);
            setError(e instanceof Error ? e.message : String(e));
        }
    }

    return (
        <main class="content-devices devices">
            <div class="container">
                <h2>Devices</h2>
                {error && <span class="error status-line" role="status">{error}</span>}

                <div class="container">
                    <h3>Pair a device</h3>
                    <span class="sand-text dim">Mint a one-time code, then enter it in the app you want to sign in. It works once, for five minutes.</span>
                    <div class="container pair-row">
                        <button
                            type="button"
                            class={btn("accent")}
                            onClick={async () => {
                                setError(null);
                                try {
                                    setCode(await API.deviceCode() as { code: string; expires: number; hint?: string });
                                    setCopied(false);
                                } catch (e) {
                                    setError(e instanceof Error ? e.message : String(e));
                                }
                            }}
                        >
                            <KeyRound size={18} /> Get pairing code
                        </button>
                        {code && (
                            <div class="container pair-code">
                                <span class={expired ? "code expired" : "code"}>{code.code}</span>
                                <button
                                    type="button"
                                    class={btn("panel")}
                                    title="Copy pairing code"
                                    aria-label="Copy pairing code"
                                    onClick={copyCode}
                                    disabled={expired}
                                >
                                    {copied ? <Check size={15} /> : <Copy size={15} />}
                                </button>
                                <span class="sand-text dim code-ttl">
                                    {expired
                                        ? "Expired — get a new code"
                                        : `Expires in ${countdown(remaining)}`}
                                </span>
                            </div>
                        )}
                        {code?.hint && <span class="sand-text dim">{code.hint}</span>}
                    </div>
                </div>

                <hr class="separator" />

                <div class="container">
                    <div class="container section-head">
                        <h3>This account's devices</h3>
                        <button type="button" class={btn("panel")} title="Refresh devices" aria-label="Refresh devices" onClick={load}>
                            <RefreshCw size={15} />
                        </button>
                        <button
                            type="button"
                            class={btn("panel")}
                            onClick={() => confirmAct(
                                "Remove devices not seen in 30+ days?",
                                () => API.cleanupDevices(),
                            )}
                        >
                            Clean up stale
                        </button>
                        <button
                            type="button"
                            class={btn("panel")}
                            onClick={() => confirmAct(
                                "Forget every device? You will need to pair them again.",
                                () => API.clearDevices(),
                            )}
                        >
                            Forget all
                        </button>
                    </div>
                    {devices == null && (
                        <span class="sand-text dim">Loading devices…</span>
                    )}
                    {devices != null && (
                        devices.length === 0
                            ? (
                                <EmptyState
                                    class="devices-empty"
                                    icon={<MonitorSmartphone size={22} />}
                                    title="No devices yet"
                                    body="Pair a phone, a desktop app or another browser to control playback from it."
                                />
                            )
                            : (
                                <>
                                    {devices.map(d => {
                                        const { label, title } = when(d.last_seen);
                                        // Coerce to real booleans: `0 && <span>` renders a stray "0".
                                        const isActive = Boolean(d.is_active);
                                        const online = Boolean(d.last_seen) &&
                                            (Date.now() / 1000 - d.last_seen) < 60;
                                        const track = d.track_title ? ` · ${d.track_title}` : "";
                                        const displayName = d.name || d.user_agent || "Unknown device";
                                        return (
                                            <div class="container device" key={d.id}>
                                                <div class="container device-head">
                                                    <span class="device-icon" title={deviceLabel(d.user_agent)} aria-label={deviceLabel(d.user_agent)}>
                                                        <MonitorSmartphone size={18} />
                                                    </span>
                                                    <div class="container device-name-wrap">
                                                        {renaming === d.id ? (
                                                            <input
                                                                ref={renameInput}
                                                                class="rename-input"
                                                                defaultValue={displayName}
                                                                autoFocus
                                                                onBlur={() => renameDevice(d.id)}
                                                                onKeyDown={(e: any) => {
                                                                    if (e.key === "Enter") renameDevice(d.id);
                                                                    if (e.key === "Escape") { setRenaming(null); load(); }
                                                                }}
                                                            />
                                                        ) : (
                                                            <>
                                                                <span class="sand-text device-name">
                                                                    {`${displayName}${isActive ? " · active speaker" : ""}`}
                                                                </span>
                                                                {isActive ? (
                                                                    <span class="online-dot" title="Online (seen in the last minute)" aria-label="Online">
                                                                        <Circle size={7} fill="currentColor" />
                                                                    </span>
                                                                ) : online ? (
                                                                    <span class="online-dot" title={title} aria-label="Online recently">
                                                                        <Circle size={7} fill="currentColor" />
                                                                    </span>
                                                                ) : null}
                                                            </>
                                                        )}
                                                    </div>
                                                    <button
                                                        type="button"
                                                        class={btn("panel")}
                                                        title={renaming === d.id ? "Cancel" : "Rename"}
                                                        aria-label={renaming === d.id ? "Cancel" : "Rename"}
                                                        onClick={() => setRenaming(renaming === d.id ? null : d.id)}
                                                        disabled={renaming != null && renaming !== d.id}
                                                    >
                                                        <X size={13} />
                                                    </button>
                                                    {!isActive ? (
                                                        <button
                                                            type="button"
                                                            class={btn("panel")}
                                                            aria-label="Make active speaker"
                                                            disabled={activating != null && activating !== d.id}
                                                            onClick={() => activateDevice(d.id)}
                                                        >
                                                            {activating === d.id ? "Activating…" : <MonitorSmartphone size={15} />}
                                                        </button>
                                                    ) : null}
                                                    <button
                                                        type="button"
                                                        class={btn("danger")}
                                                        title="Forget device"
                                                        aria-label="Forget device"
                                                        onClick={() => forgetDevice(d.id)}
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                                <span class="device-meta dim" title={title}>
                                                    {`${deviceIp(d)}${track} · seen ${label}`}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </>
                            )
                    )}
                </div>

                <hr class="separator" />

                <div class="container">
                    <h3>Sign-in tokens</h3>
                    <span class="sand-text dim">Long-lived credentials for native clients. Revoking one signs that client out.</span>
                    {tokens == null || tokens.length === 0
                        ? <span class="sand-text dim">No tokens.</span>
                        : tokens.map(t => (
                            <div class="container device" key={t.id}>
                                <span class="sand-text device-name">{`mcd_${t.prefix}… · ${t.name || "unnamed"}`}</span>
                                <span class="sand-text dim device-meta">
                                    {`created ${when(t.created).label} · last used ${when(t.last_used).label}${t.revoked ? " · revoked" : ""}`}
                                </span>
                                {!t.revoked ? (
                                    <button
                                        type="button"
                                        class={btn("danger")}
                                        title="Revoke token"
                                        aria-label="Revoke token"
                                        onClick={() => confirmAct(
                                            "Revoke this token? That client will be signed out.",
                                            () => API.revokeDeviceToken(t.id),
                                        )}
                                    >
                                        <Trash2 size={15} />
                                    </button>
                                ) : null}
                            </div>
                        ))}
                </div>
            </div>
        </main>
    );
}

/** Loopback/proxy addresses say nothing useful about a device. */
const LOOPBACK_IPS = new Set(["", "0.0.0.0", "127.0.0.1", "::1", "::", "localhost"]);

function deviceIp(d: any): string {
    const ip = String(d.ip ?? "").trim();
    if (LOOPBACK_IPS.has(ip.toLowerCase())) return "Local network";
    return ip;
}
