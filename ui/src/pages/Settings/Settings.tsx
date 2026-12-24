import { useCallback, useEffect, useState } from "preact/hooks";
import { useSignal } from "@preact/signals";
import {
    Check, CircleCheck, CircleDashed, Download, KeyRound, LogIn,
    Link2, LogOut, Mail, MessageCircle, RefreshCw, Save, Send, Server, Settings as SettingsGlyph,
    Smartphone, Sparkles, Unlink, WifiOff,
} from "lucide-preact";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { check as checkUpdate } from "@tauri-apps/plugin-updater";
import { API, getServerUrl, registerServerOrigin, setServerUrl, userFromJson } from "../../common/net/api";
import type { DiscordStatus, RoturStatus } from "../../common/net/types";
import { currentUser, logout } from "../../common/auth";
import { discordPresenceStatus } from "../../common/discordPresence";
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
    ["discord_presence", "Discord Rich Presence (this device)"],
];

const STATUS_LYRICS_TOGGLES: [string, string][] = [
    ["rotur_lyrics", "Rotur status lyrics"],
];

async function loadStatusLyrics(): Promise<Record<string, boolean>> {
    try {
        const data = await API.statusLyrics();
        return {
            status_lyrics: !!data.status_lyrics,
            rotur_lyrics: !!data.effective?.rotur,
        };
    } catch {
        return {};
    }
}

async function saveStatusLyrics(values: Prefs) {
    try {
        await API.saveStatusLyrics({
            status_lyrics: !!values.rotur_lyrics,
            rotur_lyrics: !!values.rotur_lyrics,
        });
    } catch {
        throw new Error("Couldn’t save your status lyric settings. Please try again.");
    }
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
    const [serverUrl, setServerUrlInput] = useState(getServerUrl());
    const [rewind, setRewind] = useState<{
        enabled: boolean; timezone: string; retention: string; snapshots: unknown[];
    } | null>(null);
    const [rewindBusy, setRewindBusy] = useState(false);
    const [rewindError, setRewindError] = useState<string | null>(null);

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
            setDiscord(await API.discordStatus());
            setDiscordError(null);
        } catch (e) {
            setDiscordError(e instanceof Error ? e.message : String(e));
        }
    }, []);

    const loadRewind = useCallback(async () => {
        try {
            setRewind(await API.rewind() as {
                enabled: boolean; timezone: string; retention: string; snapshots: unknown[];
            });
            setRewindError(null);
        } catch (e) {
            setRewindError(e instanceof Error ? e.message : String(e));
        }
    }, []);

    const toggleRewind = useCallback(async (enabled: boolean) => {
        setRewindBusy(true);
        setRewindError(null);
        try {
            setRewind(await API.updateRewind({ enabled }) as {
                enabled: boolean; timezone: string; retention: string; snapshots: unknown[];
            });
        } catch (e) {
            setRewindError(e instanceof Error ? e.message : String(e));
        } finally {
            setRewindBusy(false);
        }
    }, []);

    async function saveServerUrl() {
        const next = serverUrl.trim().replace(/\/+$/, "");
        const current = getServerUrl();
        setServerUrl(next);
        await registerServerOrigin();
        if (next === current) return;
        if ((navigator as Navigator & { webdriver?: boolean }).webdriver) return;
        window.location.reload();
    }

    async function resetServerUrl() {
        const current = getServerUrl();
        setServerUrl("");
        setServerUrlInput("");
        await registerServerOrigin();
        if (!current) return;
        if ((navigator as Navigator & { webdriver?: boolean }).webdriver) return;
        window.location.reload();
    }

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
                setError("Couldn’t load your settings right now. Saving is paused so nothing gets overwritten.");
            }
        });
        email.value = currentUser.value?.email ?? "";
        void loadMeta();
        void loadRewind();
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
    const roturDetail = roturError ?? describeRoturDetail(rotur);
    const discordLinked = discord?.linked ?? false;
    const discordLabel = describeDiscord(discord);
    const discordDetail = discordError ?? describeDiscordDetail(discord);
    const presenceState = discordPresenceStatus.value;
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
                        <h3>Rotur account</h3>
                        <div class="container status-line" role="status">
                            {roturLinked && rotur?.session_valid
                                ? <CircleCheck size={18} class="status-ok" />
                                : <CircleDashed size={18} class="status-idle" />}
                            <span class="sand-text">{roturLabel}</span>
                            <button type="button" class={btn("panel")} title="Refresh Rotur status" aria-label="Refresh Rotur status" onClick={loadRotur}>
                                <RefreshCw size={14} />
                            </button>
                        </div>
                        <span class="sand-text dim">{roturDetail}</span>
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

                    <div class="container settings-card">
                        <h3>Discord account</h3>
                        <div class="container status-line" role="status">
                            {discordLinked
                                ? <CircleCheck size={18} class="status-ok" />
                                : <CircleDashed size={18} class="status-idle" />}
                            <span class="sand-text">{discordLabel}</span>
                            <button type="button" class={btn("panel")} title="Refresh Discord status" aria-label="Refresh Discord status" onClick={loadDiscord}>
                                <RefreshCw size={14} />
                            </button>
                        </div>
                        <span class="sand-text dim">{discordDetail}</span>
                        <div class="container status-actions">
                            <a class={btn("accent")} href={API.discordAuthorizeUrl()}>
                                <MessageCircle size={16} /> {discordLinked ? "Reconnect Discord" : "Sign in with Discord"}
                            </a>
                            {discordLinked && (
                                <button type="button" class={btn("danger")} onClick={unlinkDiscord}>
                                    <Unlink size={16} /> Unlink
                                </button>
                            )}
                        </div>
                        <span class={presenceState.error ? "sand-text dim warning" : "sand-text dim"}>
                            {presenceState.error
                                ? `This device: ${presenceState.error}`
                                : presenceState.connected
                                    ? "This device: Discord Rich Presence connected."
                                    : "This device: Discord Rich Presence starts when you play in this browser or desktop app."}
                        </span>
                    </div>

                    <div class="container settings-card">
                        <h3>Status lyrics</h3>
                        <span class="sand-text dim">Add a short lyric excerpt (up to 90 characters) to your Rotur status. Turning it off restores the plain status.</span>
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
                        <span class="sand-text dim">{settings.rotur_lyrics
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

                    <UpdaterCard />

                    {currentUser.value?.is_admin && <YouTubeCookiesCard />}

                    {currentUser.value?.is_admin && <hr class="separator" />}

                    <div class="container settings-card">
                        <h3>Server</h3>
                        <span class="sand-text dim">For the desktop app or custom setups. Leave blank to use this site’s server.</span>
                        <label class="container formal-input sand-field">
                            <span class="label">Server URL</span>
                            <input
                                class="sand-input"
                                placeholder="https://glassmusic.sdisk.us"
                                value={serverUrl}
                                onInput={(e) => setServerUrlInput((e.target as HTMLInputElement).value)}
                            />
                        </label>
                        <div class="container status-actions">
                            <button type="button" class={btn("accent")} onClick={saveServerUrl}>
                                <Server size={15} /> Save server
                            </button>
                            <button type="button" class={btn("panel")} onClick={resetServerUrl}>
                                Use this site
                            </button>
                        </div>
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
                            ? <span class="sand-text dim">No downloads are available right now.</span>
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
                        <h3>Rewind</h3>
                        <span class="sand-text dim">{rewind?.enabled
                            ? `Monthly recaps and a yearly recap use ${rewind.timezone}. ${rewind.retention}`
                            : "Monthly recaps plus a bigger yearly recap, published Dec 1 at 01:00 in your local timezone. Off by default."}</span>
                        {rewindError && (
                            <span class="error status-line" role="status">{rewindError}</span>
                        )}
                        <div class="container status-actions">
                            <button
                                type="button"
                                class={btn(rewind?.enabled ? "panel" : "subtle")}
                                disabled={rewindBusy || !rewind}
                                aria-pressed={!!rewind?.enabled}
                                onClick={() => void toggleRewind(!rewind?.enabled)}
                            >
                                {rewind?.enabled && <Check size={15} />}
                                {rewindBusy ? "Saving…" : rewind?.enabled ? "Turn off Rewind" : "Turn on Rewind"}
                            </button>
                            <a class={btn("panel")} href="/rewind">
                                <Sparkles size={15} /> Open Rewind
                            </a>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}


function desktopErrorMessage(e: unknown): string {
    if (typeof e === "string") return e;
    if (e instanceof Error) return e.message;
    return String(e);
}

function YouTubeCookiesCard() {
    const [status, setStatus] = useState<{ configured: boolean; bytes: number; updated: number } | null>(null);
    const [value, setValue] = useState("");
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<string | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [desktop, setDesktop] = useState(false);
    const [signInOpen, setSignInOpen] = useState(false);

    async function load() {
        try {
            setStatus(await API.youtubeCookiesStatus());
        } catch { /* ignore */ }
    }
    useEffect(() => {
        void (async () => {
            if (!isTauri()) return;
            try { setDesktop(await invoke<string>("app_platform") === "desktop"); }
            catch { setDesktop(false); }
        })();
        void load();
    }, []);

    async function save() {
        setBusy(true); setErr(null); setMsg(null);
        try {
            await API.saveYoutubeCookies(value);
            setMsg("YouTube cookies saved on the server.");
            setValue("");
            await load();
        } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
        finally { setBusy(false); }
    }

    async function clear() {
        setBusy(true); setErr(null); setMsg(null);
        try {
            await API.deleteYoutubeCookies();
            setMsg("YouTube cookies removed."); await load();
        } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
        finally { setBusy(false); }
    }

    async function openSignIn() {
        setBusy(true); setErr(null); setMsg(null);
        try {
            await invoke("youtube_signin_open");
            setSignInOpen(true);
        } catch (e) { setErr(desktopErrorMessage(e)); }
        finally { setBusy(false); }
    }

    async function cancelSignIn() {
        setBusy(true); setErr(null);
        try {
            await invoke("youtube_signin_close");
        } catch { /* the window may already be closed */ }
        setSignInOpen(false);
        setBusy(false);
    }

    async function saveFromSignIn() {
        setBusy(true); setErr(null); setMsg(null);
        try {
            const cookies = await invoke<string>("youtube_signin_collect");
            await API.saveYoutubeCookies(cookies);
            try { await invoke("youtube_signin_close"); } catch { /* window may already be closed */ }
            setSignInOpen(false);
            setMsg("YouTube cookies saved on the server.");
            await load();
        } catch (e) {
            const message = desktopErrorMessage(e);
            if (message.includes("not open")) setSignInOpen(false);
            setErr(message);
        } finally { setBusy(false); }
    }

    return (
        <div class="container settings-card">
            <h3>YouTube cookies (admin)</h3>
            {desktop && (
                <>
                    <span class="sand-text dim">Sign in to YouTube Music inside this app. When you tap Save cookies, the YouTube and Google cookies from that sign-in session go to your server (admin only) and are stored for the downloader. They are never shown back or logged. The sign-in window’s cookies are cleared when it closes.</span>
                    <div class="container status-actions">
                        {!signInOpen ? (
                            <button type="button" class={btn("accent")} disabled={busy} onClick={() => void openSignIn()}>
                                <LogIn size={15} /> Open YouTube Music sign-in
                            </button>
                        ) : (
                            <>
                                <button type="button" class={btn("accent")} disabled={busy} onClick={() => void saveFromSignIn()}>
                                    <Save size={15} /> Save cookies from sign-in
                                </button>
                                <button type="button" class={btn("panel")} disabled={busy} onClick={() => void cancelSignIn()}>
                                    Cancel sign-in
                                </button>
                            </>
                        )}
                    </div>
                </>
            )}
            <span class="sand-text dim">Paste a Netscape <code>cookies.txt</code> exported from a logged-in YouTube Music session. Stored on the server (data/cookies.txt) and used by the downloader to avoid bot/format blocks. Never shown back.</span>
            <span class="sand-text dim">{status?.configured ? `Configured (${status.bytes} bytes).` : "Not configured."}</span>
            {err && <span class="error status-line" role="status">{err}</span>}
            {msg && <span class="sand-text">{msg}</span>}
            <label class="container formal-input sand-field">
                <span class="label">cookies.txt contents</span>
                <textarea class="sand-input" rows={5} value={value} placeholder="# Netscape HTTP Cookie File..." onInput={(e) => setValue((e.target as HTMLTextAreaElement).value)} />
            </label>
            <div class="container status-actions">
                <button type="button" class={btn("accent")} disabled={busy || !value.trim()} onClick={() => void save()}><Save size={15} /> Save cookies</button>
                <button type="button" class={btn("panel")} disabled={busy || !status?.configured} onClick={() => void clear()}>Remove</button>
            </div>
        </div>
    );
}
function UpdaterCard() {
    const [desktop, setDesktop] = useState(false);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState<string | null>(null);
    const [err, setErr] = useState<string | null>(null);

    useEffect(() => {
        void (async () => {
            if (!isTauri()) return;
            try { setDesktop(await invoke<string>("app_platform") === "desktop"); }
            catch { setDesktop(false); }
        })();
    }, []);

    async function checkForUpdate() {
        setBusy(true); setErr(null); setStatus(null);
        try {
            const update = await checkUpdate();
            if (!update) {
                setStatus("You are running the latest desktop version.");
                return;
            }
            setStatus(`Downloading ${update.version}…`);
            await update.downloadAndInstall();
            setStatus(`${update.version} installed. Restart glassmusic to apply it.`);
        } catch (e) {
            setErr(desktopErrorMessage(e));
        } finally { setBusy(false); }
    }

    if (!desktop) return null;
    return (
        <div class="container settings-card">
            <h3>App updates</h3>
            <span class="sand-text dim">Check for a signed desktop update from the release channel. Updates are verified before installation.</span>
            {err && <span class="error status-line" role="status">{err}</span>}
            {status && <span class="sand-text" role="status">{status}</span>}
            <div class="container status-actions">
                <button type="button" class={btn("panel")} disabled={busy} onClick={() => void checkForUpdate()}>
                    <Download size={15} /> {busy ? "Checking…" : "Check for updates"}
                </button>
            </div>
        </div>
    );
}

function describeRotur(s: RoturStatus | null): string {
    if (!s) return "Checking link status…";
    if (!s.configured) return "Rotur sign-in is not configured on this server.";
    if (!s.linked) return "Not linked — sign in with Rotur to use the same account.";
    if (!s.session_valid) return "Linked, but the session needs a refresh — sign in again.";
    return `Linked as @${s.rotur_username || s.rotur_id || "Rotur"}`;
}

function describeRoturDetail(s: RoturStatus | null): string {
    if (!s) return "Checking link status…";
    if (!s.linked) return "Linking lets you sign in with Rotur and use the same account on rotur.dev.";
    return "Rotur status runs on your device. Use tools/glassmusic_presence.py to publish it from your machine.";
}

function describeDiscord(s: DiscordStatus | null): string {
    if (!s) return "Checking link status…";
    if (!s.configured) return "Discord sign-in is not configured on this server.";
    if (!s.linked) return "Not linked — sign in with Discord to use the same account.";
    return `Linked as @${s.discord_username || s.discord_id || "Discord"}`;
}

function describeDiscordDetail(s: DiscordStatus | null): string {
    if (!s) return "Checking link status…";
    if (!s.linked) return "Linking lets you sign in with Discord. Rich Presence itself runs on your device.";
    return "Discord Rich Presence runs on your device. This browser/desktop app can publish it while playing, or run tools/glassmusic_presence.py.";
}
