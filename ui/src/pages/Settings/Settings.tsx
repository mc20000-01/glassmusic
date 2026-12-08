import { useCallback, useEffect, useState } from "preact/hooks";
import { useSignal } from "@preact/signals";
import {
    Check, CircleCheck, CircleDashed, Download, KeyRound,
    Link2, LogOut, Mail, RefreshCw, Save, Send, Settings as SettingsGlyph,
    Smartphone, Sparkles, Unlink, WifiOff,
} from "lucide-preact";
import { API, userFromJson } from "../../common/net/api";
import type { DiscordStatus, RoturStatus } from "../../common/net/types";
import { currentUser, logout } from "../../common/auth";
import { activityError } from "../../common/player";
import { flushOutbox, pendingWrites } from "../../common/net/api";
import { PasswordInput } from "../../components/PasswordInput/PasswordInput";
import {
    applyPrefs, dynamicColour, loadPrefs, playfulMotion, setAccentPreference, setAutoplayPreference,
    setIconFilledPreference, setIconStrokePreference, setPalettePreference,
    setPlayfulMotionPreference, type Settings as Prefs,
} from "../../common/prefs";
import {
    DEFAULT_ICON_STROKE, ICON_STROKE_CHOICES, PALETTE_FAMILIES, resolvePalette,
} from "../../common/theme";

import "./style.css";

const TOGGLES: [string, string][] = [
    ["covers", "Show cover art"],
    ["dynamic_colour", "Blend theme with cover colours"],
    ["hide_explicit", "Hide explicit tracks"],
    ["autoplay", "Autoplay"],
    ["prefetch", "Prefetch the next track"],
    ["offline_audio", "Keep audio offline (downloads)"],
    ["remember_volume", "Remember volume"],
    ["private", "Private listening"],
    ["yt_stats", "Show YouTube stats"],
    ["rotur_activity", "Share as Rotur activity"],
    ["discord_activity", "Share as Discord activity"],
];

const STATUS_LYRICS_TOGGLES: [string, string][] = [
    ["rotur_lyrics", "Rotur status lyrics"],
    ["discord_lyrics", "Discord status lyrics"],
];

async function loadStatusLyrics(): Promise<Record<string, boolean>> {
    try {
        const res = await fetch("/api/auth/status/lyrics", { credentials: "same-origin" });
        if (!res.ok) return {};
        const data = await res.json();
        return {
            status_lyrics: !!data.status_lyrics,
            rotur_lyrics: !!data.effective?.rotur,
            discord_lyrics: !!data.effective?.discord,
        };
    } catch {
        return {};
    }
}

async function saveStatusLyrics(values: Prefs) {
    const res = await fetch("/api/auth/status/lyrics", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            status_lyrics: !!(values.rotur_lyrics && values.discord_lyrics),
            rotur_lyrics: !!values.rotur_lyrics,
            discord_lyrics: !!values.discord_lyrics,
        }),
    });
    if (!res.ok) throw new Error("Could not save status lyric preferences.");
}

function btn(variant: "accent" | "subtle" | "panel" | "danger" = "panel", extra = ""): string {
    const map = {
        accent: "sand-btn--primary",
        subtle: "sand-btn--subtle",
        panel: "sand-btn--secondary",
        danger: "sand-btn--danger",
    } as const;
    return ["button", "sand-btn", map[variant], extra].filter(Boolean).join(" ");
}

export function SettingsPage() {
    const [settings, setSettings] = useState<Prefs | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const oldPw = useSignal("");
    const newPw = useSignal("");
    const email = useSignal("");

    const [rotur, setRotur] = useState<RoturStatus | null>(null);
    const [roturError, setRoturError] = useState<string | null>(null);
    const [discord, setDiscord] = useState<DiscordStatus | null>(null);
    const [discordError, setDiscordError] = useState<string | null>(null);
    const [builds, setBuilds] = useState<any[]>([]);
    const [pending, setPending] = useState(0);
    const [emailTarget, setEmailTarget] = useState("");
    const [wrapped, setWrapped] = useState<{
        enabled: boolean; timezone: string; retention: string; snapshots: unknown[];
    } | null>(null);
    const [wrappedBusy, setWrappedBusy] = useState(false);
    const [wrappedError, setWrappedError] = useState<string | null>(null);

    const loadRotur = useCallback(async () => {
        try {
            setRotur(await API.roturStatus());
            setRoturError(null);
        } catch (e) {
            setRoturError(e instanceof Error ? e.message : String(e));
        }
    }, []);

    const loadDiscord = useCallback(async () => {
        try {
            setDiscord(await API.discordStatus() as DiscordStatus);
            setDiscordError(null);
        } catch (e) {
            setDiscordError(e instanceof Error ? e.message : String(e));
        }
    }, []);

    const loadWrapped = useCallback(async () => {
        try {
            setWrapped(await API.wrapped() as {
                enabled: boolean; timezone: string; retention: string; snapshots: unknown[];
            });
            setWrappedError(null);
        } catch (e) {
            setWrappedError(e instanceof Error ? e.message : String(e));
        }
    }, []);

    const toggleWrapped = useCallback(async (enabled: boolean) => {
        setWrappedBusy(true);
        setWrappedError(null);
        try {
            setWrapped(await API.updateWrapped({ enabled }) as {
                enabled: boolean; timezone: string; retention: string; snapshots: unknown[];
            });
        } catch (e) {
            setWrappedError(e instanceof Error ? e.message : String(e));
        } finally {
            setWrappedBusy(false);
        }
    }, []);

    const loadMeta = useCallback(async () => {
        try {
            const [b, p] = await Promise.all([
                API.builds().catch(() => ({ builds: [] })),
                pendingWrites().catch(() => 0),
            ]);
            setBuilds(b.builds ?? []);
            setPending(p);
        } catch { /* all sources are optional */ }
    }, []);

    useEffect(() => {
        loadPrefs().then(async s => {
            const lyrics = await loadStatusLyrics();
            setSettings({ ...(s ?? {}), ...lyrics });
            if (s == null) {
                setLoadFailed(true);
                setError("Could not load preferences. Saving is disabled so nothing is overwritten.");
            }
        });
        email.value = currentUser.value?.email ?? "";
        void loadMeta();
        void loadWrapped();
    }, []);

    useEffect(() => {
        void loadRotur();
        void loadDiscord();
        const refresh = () => {
            if (document.visibilityState === "visible") {
                void loadRotur();
                void loadDiscord();
                void loadMeta();
            }
        };
        document.addEventListener("visibilitychange", refresh);
        window.addEventListener("focus", refresh);
        return () => {
            document.removeEventListener("visibilitychange", refresh);
            window.removeEventListener("focus", refresh);
        };
    }, [loadRotur, loadDiscord, loadMeta]);

    function set(key: string, value: unknown) {
        setSettings(s => ({ ...(s ?? {}), [key]: value }));
        if (key === "theme") setPalettePreference(String(value));
        if (key === "accent") setAccentPreference(String(value ?? ""));
        if (key === "dynamic_colour") dynamicColour.value = !!value;
        if (key === "iconStroke") setIconStrokePreference(value);
        if (key === "iconFilled") setIconFilledPreference(value);
        setDirty(true);
        setMessage(null);
    }

    async function save() {
        if (loadFailed) return;
        setError(null);
        setMessage(null);
        setSaving(true);
        try {
            await API.saveSettings(settings ?? {});
            await saveStatusLyrics(settings ?? {});
            applyPrefs(settings ?? {});
            if (settings && "autoplay" in settings)
                setAutoplayPreference(settings.autoplay !== false);
            setDirty(false);
            setMessage("Preferences saved.");
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setSaving(false);
        }
    }

    async function changePassword() {
        setError(null);
        setMessage(null);
        try {
            await API.changePassword(oldPw.peek(), newPw.peek());
            oldPw.value = "";
            newPw.value = "";
            setMessage("Password changed.");
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }

    async function saveEmail() {
        setError(null);
        setMessage(null);
        try {
            const me = await API.setEmail(email.peek().trim());
            currentUser.value = userFromJson(me);
            setMessage("Email saved — password resets go there.");
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }

    async function unlinkRotur() {
        if (!window.confirm("Unlink Rotur from this account?")) return;
        setRoturError(null);
        try {
            await API.roturUnlink();
            await loadRotur();
            setMessage("Rotur account unlinked.");
        } catch (e) {
            setRoturError(e instanceof Error ? e.message : String(e));
        }
    }

    async function unlinkDiscord() {
        if (!window.confirm("Unlink Discord from this account?")) return;
        setDiscordError(null);
        try {
            await API.discordUnlink();
            await loadDiscord();
            setMessage("Discord account unlinked.");
        } catch (e) {
            setDiscordError(e instanceof Error ? e.message : String(e));
        }
    }

    async function emailBuild(kind: string) {
        setError(null);
        const target = emailTarget.trim() || email.peek().trim() || currentUser.value?.email || "";
        if (!target) {
            setError("Set an email address above first.");
            return;
        }
        try {
            await API.emailBuild(target, kind);
            setMessage(`Build link sent to ${target}.`);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }

    async function syncNow() {
        try {
            const n = await flushOutbox();
            setPending(await pendingWrites());
            setMessage(n ? `Synced ${n} offline change${n === 1 ? "" : "s"}.` : "Everything is up to date.");
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }

    const roturLinked = rotur?.linked ?? false;
    const roturLabel = describeRotur(rotur);
    const roturDetail = activityError.value
        ? `Activity error: ${activityError.value}`
        : !rotur?.activity?.ready && roturLinked
            ? (rotur?.activity?.reason ?? "Activity is not ready.")
            : roturDetailReady(rotur);
    const discordLinked = discord?.linked ?? false;
    const discordLabel = describeDiscord(discord);
    const discordDetail = discordPresenceHint(discord?.presence ?? null);

    return (
        <main class="content-settings settings">
            {settings != null && (
                <div class="container">
                    <h2>Settings</h2>
                    {(message || error) && (
                        <span class={error ? "error status-line" : "status status-line"} role="status">
                            {error ?? message}
                        </span>
                    )}

                    <div class="container settings-card">
                        <h3>Account</h3>
                        <span class="sand-text">{currentUser.value?.username ?? "—"}</span>
                        <span class="sand-text dim">{currentUser.value?.is_admin ? "Administrator" : "Listener"}</span>
                        <button type="button" class={btn("panel")} onClick={() => logout().then(() => { window.location.href = "/auth"; })}>
                            <LogOut size={18} /> Log out
                        </button>
                    </div>

                    <hr class="separator" />

                    <div class="container settings-card">
                        <h3>Appearance</h3>
                        <div class="wrap-list" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                            {PALETTE_FAMILIES.map(f => {
                                const active = resolvePalette(settings.theme);
                                const selected = active.family === f.id;
                                const preview = f[active.mode];
                                return (
                                    <button
                                        key={f.id}
                                        type="button"
                                        class={btn(selected ? "subtle" : "panel", "palette-card")}
                                        title={`Use ${f.name} palette`}
                                        onClick={() => set("theme", f.id)}
                                    >
                                        <span
                                            class="palette-card-swatch"
                                            style={{ background: preview.bg, borderColor: preview.line }}
                                        >
                                            <span style={{ background: preview.accent }} />
                                        </span>
                                        <span class="sand-text">{f.name}</span>
                                        {selected && <Check size={16} class="palette-card-check" />}
                                    </button>
                                );
                            })}
                        </div>

                        <div class="wrap-list" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                            {ICON_STROKE_CHOICES.map(choice => {
                                const selected =
                                    Number(settings.iconStroke ?? DEFAULT_ICON_STROKE) === choice;
                                return (
                                    <button
                                        key={choice}
                                        type="button"
                                        class={btn(selected ? "subtle" : "panel", "icon-choice")}
                                        title={`Use ${choice}x Lucide icons`}
                                        onClick={() => set("iconStroke", choice)}
                                    >
                                        <SettingsGlyph size={18} class="icon-choice-sample" />
                                        <span class="sand-text">{`${choice}x`}</span>
                                        {selected && <Check size={15} class="palette-card-check" />}
                                    </button>
                                );
                            })}
                        </div>
                        <button
                            type="button"
                            class={btn(settings.iconFilled ? "subtle" : "panel", "icon-toggle")}
                            onClick={() => set("iconFilled", !settings.iconFilled)}
                        >
                            <CircleCheck size={16} />
                            <span class="sand-text">Filled icons</span>
                            {!!settings.iconFilled && <Check size={15} class="palette-card-check" />}
                        </button>
                        <button
                            type="button"
                            class={btn(playfulMotion.value ? "subtle" : "panel", "icon-toggle")}
                            title="Stored on this device; reduced-motion settings still win"
                            onClick={() => setPlayfulMotionPreference(!playfulMotion.value)}
                        >
                            <Sparkles size={16} />
                            <span class="sand-text">Playful motion</span>
                            {playfulMotion.value && <Check size={15} class="palette-card-check" />}
                        </button>
                    </div>

                    <hr class="separator" />

                    <div class="container settings-card">
                        <h3>Email</h3>
                        <label class="container formal-input sand-field">
                            <span class="label">Email address</span>
                            <input
                                class="sand-input"
                                value={email.value}
                                placeholder="you@example.com"
                                onInput={(e) => { email.value = (e.target as HTMLInputElement).value; }}
                            />
                        </label>
                        <button type="button" class={btn("accent")} onClick={saveEmail}>
                            <Mail size={16} /> Save email
                        </button>
                    </div>

                    <hr class="separator" />

                    <div class="container settings-card">
                        <h3>Rotur status</h3>
                        <div class="container status-line" role="status">
                            {roturLinked && rotur?.session_valid
                                ? <CircleCheck size={18} class="status-ok" />
                                : <CircleDashed size={18} class="status-idle" />}
                            <span class="sand-text">{roturLabel}</span>
                            <button type="button" class={btn("panel")} title="Refresh Rotur status" aria-label="Refresh Rotur status" onClick={loadRotur}>
                                <RefreshCw size={14} />
                            </button>
                        </div>
                        <span class={roturLinked && !rotur?.activity?.ready ? "sand-text dim warning" : "sand-text dim"}>
                            {roturError ?? roturDetail}
                        </span>
                        <div class="container status-actions">
                            <a class={btn("accent")} href={API.roturAuthorizeUrl()}>
                                <Link2 size={16} /> {roturLinked ? "Reconnect Rotur" : "Sign in with Rotur"}
                            </a>
                            {roturLinked && (
                                <button type="button" class={btn("danger")} onClick={unlinkRotur}>
                                    <Unlink size={16} /> Unlink
                                </button>
                            )}
                        </div>
                    </div>

                    <hr class="separator" />

                    <div class="container settings-card">
                        <h3>Discord</h3>
                        <div class="container status-line" role="status">
                            {discordLinked && discord?.session_valid
                                ? <CircleCheck size={18} class="status-ok" />
                                : <CircleDashed size={18} class="status-idle" />}
                            <span class="sand-text">{discordLabel}</span>
                            <button type="button" class={btn("panel")} title="Refresh Discord status" aria-label="Refresh Discord status" onClick={loadDiscord}>
                                <RefreshCw size={14} />
                            </button>
                        </div>
                        <span class="sand-text dim">{discordError ?? discordDetail}</span>
                        <div class="container status-actions">
                            {discord?.configured ? (
                                <a class={btn("accent")} href={API.discordAuthorizeUrl()}>
                                    <Link2 size={16} /> {discordLinked ? "Reconnect Discord" : "Link Discord"}
                                </a>
                            ) : (
                                <button
                                    type="button"
                                    class={btn("accent")}
                                    disabled
                                    title="Set DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET on the server to enable linking"
                                >
                                    <Link2 size={16} /> Link Discord
                                </button>
                            )}
                            {discordLinked && (
                                <button type="button" class={btn("danger")} onClick={unlinkDiscord}>
                                    <Unlink size={16} /> Unlink
                                </button>
                            )}
                        </div>
                    </div>

                    <hr class="separator" />

                    <div class="container settings-card">
                        <h3>Status lyrics</h3>
                        <span class="sand-text dim">Add a short lyric excerpt (up to 90 characters) to the status you share. Each service has its own toggle; turning both off restores the plain status.</span>
                        <div class="wrap-list" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                            {STATUS_LYRICS_TOGGLES.map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    class={btn(settings[key] ? "subtle" : "panel")}
                                    title={settings[key] ? "On" : "Off"}
                                    aria-pressed={!!settings[key]}
                                    onClick={() => set(key, !settings[key])}
                                >
                                    {settings[key] && <Check size={15} />}
                                    {label}
                                </button>
                            ))}
                        </div>
                        <span class="sand-text dim">{(settings.rotur_lyrics || settings.discord_lyrics)
                            ? "Status preview: Artist — Song · ♫ first lyric line from this track…"
                            : "Status preview: Artist — Song (no lyrics)"}</span>
                    </div>

                    <hr class="separator" />

                    <div class="container settings-card">
                        <h3>Change password</h3>
                        <label class="container formal-input sand-field">
                            <span class="label">Current password</span>
                            <PasswordInput value={oldPw} />
                        </label>
                        <label class="container formal-input sand-field">
                            <span class="label">New password</span>
                            <PasswordInput value={newPw} />
                        </label>
                        <button
                            type="button"
                            class={btn("accent")}
                            disabled={oldPw.value == "" || newPw.value.length < 6}
                            onClick={changePassword}
                        >
                            <KeyRound size={18} /> Change password
                        </button>
                    </div>

                    <hr class="separator" />

                    <div class="container settings-card">
                        <h3>Offline sync</h3>
                        <span class="sand-text dim">{`${pending} change${pending === 1 ? "" : "s"} waiting to sync.`}</span>
                        <div class="container status-actions">
                            <button type="button" class={btn("panel")} disabled={pending === 0} onClick={syncNow}>
                                <RefreshCw size={15} /> Sync now
                            </button>
                            <WifiOff size={14} />
                        </div>
                    </div>

                    <hr class="separator" />

                    <div class="container settings-card">
                        <h3>Get the app</h3>
                        {builds.length === 0
                            ? <span class="sand-text dim">No builds are published yet.</span>
                            : builds.map(b => (
                                <div class="container build-row" key={b.kind}>
                                    <Smartphone size={16} />
                                    <div class="container build-meta">
                                        <span class="sand-text">{b.label}</span>
                                        <span class="sand-text dim">{b.available
                                            ? `${b.version || "latest"} · ${b.note || ""}`
                                            : "Not built yet"}</span>
                                    </div>
                                    {b.available && (
                                        <>
                                            <a href={b.url} class="build-link" download>
                                                <Download size={14} /> Download
                                            </a>
                                            <button
                                                type="button"
                                                class={btn("panel")}
                                                title={`Email ${b.label} to ${emailTarget || "your address"}`}
                                                onClick={() => emailBuild(b.kind)}
                                            >
                                                <Send size={14} /> Email
                                            </button>
                                        </>
                                    )}
                                </div>
                            ))}
                        <label class="container formal-input sand-field">
                            <span class="label">Send a build to (optional)</span>
                            <input
                                class="sand-input"
                                value={emailTarget}
                                placeholder="you@example.com"
                                onInput={(e) => setEmailTarget((e.target as HTMLInputElement).value)}
                            />
                        </label>
                    </div>

                    <hr class="separator" />

                    <div class="container settings-card">
                        <h3>Playback</h3>
                        <div class="container">
                            <span class="sand-text">{`Volume ${Math.round(Number(settings.volume ?? 0.8) * 100)}%`}</span>
                            <input
                                type="range"
                                class="sand-range grow"
                                min={0}
                                max={1}
                                step={0.01}
                                value={Number(settings.volume ?? 0.8)}
                                aria-label="Volume"
                                onInput={(e) => set("volume", Number((e.target as HTMLInputElement).value))}
                            />
                        </div>
                        <div class="wrap-list" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                            {TOGGLES.map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    class={btn(settings[key] ? "subtle" : "panel")}
                                    title={settings[key] ? "On" : "Off"}
                                    aria-pressed={!!settings[key]}
                                    onClick={() => set(key, !settings[key])}
                                >
                                    {settings[key] && <Check size={15} />}
                                    {label}
                                </button>
                            ))}
                        </div>
                        <div class="container save-row">
                            <button
                                type="button"
                                class={btn("accent")}
                                disabled={saving || !dirty || loadFailed}
                                onClick={save}
                            >
                                <Save size={18} /> {saving ? "Saving…" : "Save preferences"}
                            </button>
                            {dirty && !loadFailed && <span class="sand-text dim">Unsaved changes</span>}
                        </div>
                    </div>

                    <div class="container settings-card">
                        <h3>Wrapped</h3>
                        <span class="sand-text dim">{wrapped?.enabled
                            ? `Monthly recaps and a yearly recap use ${wrapped.timezone}. ${wrapped.retention}`
                            : "Monthly recaps plus a bigger yearly recap, published Dec 1 at 01:00 in your local timezone. Off by default."}</span>
                        {wrappedError && (
                            <span class="error status-line" role="status">{wrappedError}</span>
                        )}
                        <div class="container status-actions">
                            <button
                                type="button"
                                class={btn(wrapped?.enabled ? "panel" : "subtle")}
                                disabled={wrappedBusy || !wrapped}
                                onClick={() => void toggleWrapped(!wrapped?.enabled)}
                            >
                                {wrapped?.enabled && <Check size={15} />}
                                {wrappedBusy ? "Saving…" : wrapped?.enabled ? "Wrapped is on" : "Turn on Wrapped"}
                            </button>
                            <a class={btn("panel")} href="/wrapped">
                                <Sparkles size={15} /> Open Wrapped
                            </a>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}

function describeRotur(s: RoturStatus | null): string {
    if (!s) return "Checking link status…";
    if (!s.configured) return "RoturLink is not configured on this server.";
    if (!s.linked) return "Not linked — sign in with Rotur to share activity.";
    if (!s.session_valid) return "Linked, but the session needs a refresh — sign in again.";
    return `Linked as @${s.rotur_username || s.rotur_id || "Rotur"}`;
}

function roturDetailReady(s: RoturStatus | null): string {
    if (!s) return "Checking link status…";
    if (!s.linked) return "Linking shares what you play as Rotur activity.";
    if (!s.activity.ready) return s.activity.reason;
    return "Activity sharing is ready.";
}

function describeDiscord(s: DiscordStatus | null): string {
    if (!s) return "Checking link status…";
    if (!s.configured)
        return `Discord linking needs ${(s.missing?.length ? s.missing : ["DISCORD_CLIENT_SECRET"]).join(" and ")}`;
    if (!s.linked) return "Not linked — control channels can still use /login";
    if (!s.session_valid) return `Linked as ${s.discord_username || s.discord_id} (refresh needed)`;
    return `Linked as ${s.discord_username || s.discord_id}`;
}

function discordPresenceHint(presence: DiscordStatus["presence"]): string {
    if (!presence) return "Shares what you play in your Discord profile when the toggle is on.";
    if (!presence.configured)
        return "Needs a Discord application id on the server (DISCORD_CLIENT_ID is enough).";
    if (!presence.available)
        return "The Discord desktop app has to run on the server — it isn't running right now.";
    return "Shares what you play in your Discord profile, with a link to the track.";
}
