/** Device-side Discord Rich Presence for the browser and desktop shells.
 *
 * Discord desktop listens on localhost WebSocket ports 6463-6472. The browser
 * (and the Tauri webview) connects there directly with the public application
 * id from GET /api/presence/config; no Discord token or secret is involved and
 * nothing is published from the server. If Discord is not running the failure
 * is kept in `discordPresenceStatus` and retried later.
 */
import { signal } from "@preact/signals";
import { API } from "./net/api";
import { peekAuth } from "./auth";

export type DiscordPresenceState = {
    connected: boolean;
    error: string;
};

export const discordPresenceStatus = signal<DiscordPresenceState>({
    connected: false,
    error: "",
});

type PresenceConfig = {
    discord_client_id?: string;
    discord_asset?: string;
    discord_ports?: number[];
};

type Playback = {
    title: string;
    artist: string;
    position: number;
    duration: number;
    playing: boolean;
};

let clientId = "";
let asset = "";
let ports: number[] = [];
let configLoaded = false;
let configPromise: Promise<boolean> | null = null;
let ws: WebSocket | null = null;
let activePort = 0;
let connecting = false;
let reconnectTimer: number | null = null;
let desired: Record<string, unknown> | null = null;
let cleared = false;
let lastSignature = "";
let enabled = true;

async function loadConfig(): Promise<boolean> {
    if (configLoaded) return !!clientId;
    if (configPromise) return configPromise;
    configPromise = (async () => {
        try {
            const cfg = (await API.presenceConfig()) as PresenceConfig;
            clientId = String(cfg.discord_client_id ?? "").trim();
            asset = String(cfg.discord_asset ?? "").trim();
            const list = Array.isArray(cfg.discord_ports) ? cfg.discord_ports : [];
            ports = list.filter(n => Number.isFinite(Number(n))).map(Number);
            if (!ports.length) ports = Array.from({ length: 10 }, (_, i) => 6463 + i);
            configLoaded = true;
        } catch {
            configLoaded = false;
        }
        return !!clientId;
    })();
    const result = await configPromise;
    configPromise = null;
    return result;
}

function wsUrl(port: number): string {
    return `ws://127.0.0.1:${port}/?v=1&client_id=${encodeURIComponent(clientId)}&encoding=json`;
}

function sendFrame(frame: Record<string, unknown>) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        try {
            ws.send(JSON.stringify(frame));
            return true;
        } catch { /* socket closed mid-send */ }
    }
    return false;
}

function clearReconnect() {
    if (reconnectTimer != null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
}

function scheduleReconnect() {
    if (!enabled || !desired || reconnectTimer != null) return;
    reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        void ensureConnection();
    }, 15_000);
}

async function ensureConnection(): Promise<boolean> {
    if (!enabled || !clientId || typeof WebSocket === "undefined") return false;
    if (ws && ws.readyState === WebSocket.OPEN) return true;
    if (connecting) return false;
    if (!ws) {
        connecting = true;
        // Probe candidates in order. The first socket that opens wins.
        for (const port of ports) {
            if (!enabled) break;
            const ok = await openSocket(port);
            if (ok) {
                connecting = false;
                return true;
            }
        }
        connecting = false;
        discordPresenceStatus.value = {
            connected: false,
            error: "Discord is not reachable on this device. Start Discord, or use the device presence agent.",
        };
        scheduleReconnect();
        return false;
    }
    return false;
}

function openSocket(port: number): Promise<boolean> {
    return new Promise(resolve => {
        let settled = false;
        let socket: WebSocket;
        try {
            socket = new WebSocket(wsUrl(port));
        } catch {
            resolve(false);
            return;
        }
        const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            resolve(ok);
        };
        const timer = window.setTimeout(() => {
            try { socket.close(); } catch { /* ignore */ }
            finish(false);
        }, 1200);
        socket.onopen = () => {
            window.clearTimeout(timer);
            if (settled) {
                try { socket.close(); } catch { /* ignore */ }
                return;
            }
            ws = socket;
            activePort = port;
            discordPresenceStatus.value = { connected: true, error: "" };
            if (desired) sendActivity(desired);
            else if (cleared) sendFrame({ cmd: "SET_ACTIVITY", args: { pid: 0, activity: null }, nonce: nonce() });
            finish(true);
        };
        socket.onmessage = event => {
            try {
                const data = JSON.parse(String(event.data));
                if (data?.ev === "ERROR") {
                    discordPresenceStatus.value = {
                        connected: true,
                        error: String(data?.data?.message || data?.message || "Discord rejected the activity"),
                    };
                }
            } catch { /* Discord sends some non-JSON keepalives */ }
        };
        socket.onerror = () => {
            window.clearTimeout(timer);
            finish(false);
        };
        socket.onclose = () => {
            window.clearTimeout(timer);
            if (!settled) {
                finish(false);
                return;
            }
            if (ws === socket) {
                ws = null;
                activePort = 0;
                discordPresenceStatus.value = { connected: false, error: "" };
                if (desired) scheduleReconnect();
            }
        };
    });
}

function nonce(): string {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function sendActivity(activity: Record<string, unknown>) {
    sendFrame({ cmd: "SET_ACTIVITY", args: { pid: 0, activity }, nonce: nonce() });
}

function signatureOf(state: Playback | null): string {
    if (!state || !state.playing || !state.title) return "idle";
    return `${state.title}\u0000${state.artist}\u0000${Math.floor(state.position / 15)}`;
}

function buildActivity(state: Playback): Record<string, unknown> {
    const track: Record<string, unknown> = {
        details: String(state.title || "glassmusic").slice(0, 128),
        state: String(state.artist || "glassmusic").slice(0, 128),
        instance: false,
    };
    const duration = Math.max(0, Number(state.duration) || 0);
    if (duration > 0) {
        const start = Date.now() - Math.max(0, Number(state.position) || 0) * 1000;
        track.timestamps = { start: Math.round(start), end: Math.round(start + duration * 1000) };
    }
    if (asset) track.assets = { large_image: asset, large_text: "glassmusic" };
    return track;
}

/** Update or clear the local Discord Rich Presence. */
export async function syncDiscordPresence(state: Playback | null, force = false) {
    enabled = true;
    if (!peekAuth()) {
        await clearDiscordPresence();
        return;
    }
    if (!(await loadConfig())) {
        discordPresenceStatus.value = {
            connected: false,
            error: "Discord Rich Presence is not configured on this server.",
        };
        return;
    }
    const sig = signatureOf(state);
    if (!force && sig === lastSignature) return;
    lastSignature = sig;
    if (sig === "idle") {
        desired = null;
        cleared = true;
        if (ws && ws.readyState === WebSocket.OPEN) {
            sendFrame({ cmd: "SET_ACTIVITY", args: { pid: 0, activity: null }, nonce: nonce() });
        }
        return;
    }
    cleared = false;
    desired = buildActivity(state as Playback);
    if (await ensureConnection()) sendActivity(desired);
}

/** Clear the activity and close the local socket (toggle off / page unload). */
export async function clearDiscordPresence() {
    lastSignature = "idle";
    desired = null;
    cleared = true;
    if (ws && ws.readyState === WebSocket.OPEN) {
        sendFrame({ cmd: "SET_ACTIVITY", args: { pid: 0, activity: null }, nonce: nonce() });
    }
    clearReconnect();
    const socket = ws;
    ws = null;
    activePort = 0;
    if (socket) {
        try { socket.onclose = null; socket.close(); } catch { /* already gone */ }
    }
    discordPresenceStatus.value = { connected: false, error: "" };
}

/** Stop all connection attempts while the setting is off. */
export function stopDiscordPresence() {
    enabled = false;
    void clearDiscordPresence();
}

export function activeDiscordPort(): number {
    return activePort;
}
