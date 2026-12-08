import { useEffect, useState } from "preact/hooks";
import {
    Ban, Check, FileText, MonitorSmartphone, Radio, RefreshCw, RotateCcw,
    ScanLine, Sparkles, Trash2, X,
} from "lucide-preact";
import { API } from "../../common/net/api";

import { Terminal } from "./Terminal";
import "./style.css";

// Admin endpoint groups, one pane each.
type Tab = "overview" | "metrics" | "requests" | "users" | "invites" | "devices" | "channels" | "enrich" | "terminal";

const TABS: { name: string; value: Tab }[] = [
    { name: "Overview", value: "overview" },
    { name: "Metrics", value: "metrics" },
    { name: "Requests", value: "requests" },
    { name: "Users", value: "users" },
    { name: "Invites", value: "invites" },
    { name: "Devices", value: "devices" },
    { name: "Channels", value: "channels" },
    { name: "Enrich", value: "enrich" },
    { name: "Terminal", value: "terminal" },
];

function when(ts?: number | null): string {
    if (!ts) return "—";
    return new Date(ts * 1000).toLocaleString();
}

function SectionHead(props: { title: string; refreshLabel?: string; onRefresh?: () => void; children?: any }) {
    return (
        <div class="container section-head">
            <h3>{props.title}</h3>
            {props.onRefresh && (
                <button
                    type="button"
                    class="button sand-btn sand-btn--secondary"
                    title={props.refreshLabel ?? "Refresh"}
                    aria-label={props.refreshLabel ?? "Refresh"}
                    onClick={props.onRefresh}
                >
                    <RefreshCw size={15} />
                </button>
            )}
            {props.children}
        </div>
    );
}

export function AdminPage() {
    const [tab, setTab] = useState<Tab>("overview");
    return (
        <main class="content-admin admin">
            <div class="container">
                <h2>Admin</h2>
                <div class="tabs admin-tabs" role="tablist" aria-label="Admin sections">
                    {TABS.map(t => (
                        <button
                            key={t.value}
                            type="button"
                            role="tab"
                            aria-selected={tab === t.value}
                            class={tab === t.value
                                ? "button sand-btn sand-btn--primary"
                                : "button sand-btn sand-btn--secondary"}
                            onClick={() => setTab(t.value)}
                        >
                            {t.name}
                        </button>
                    ))}
                </div>
                {tab == "overview" && <Overview />}
                {tab == "metrics" && <Metrics />}
                {tab == "requests" && <Requests />}
                {tab == "users" && <Users />}
                {tab == "invites" && <Invites />}
                {tab == "devices" && <AdminDevices />}
                {tab == "channels" && <Channels />}
                {tab == "enrich" && <EnrichLyrics />}
                {tab == "terminal" && <Terminal />}
            </div>
        </main>
    );
}

/** Library stats and the scan button. */
function Overview() {
    const [data, setData] = useState<any>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [scanning, setScanning] = useState(false);
    const [rooms, setRooms] = useState<any[] | null>(null);

    function load() {
        API.adminStats()
            .then(d => { setData(d); setMessage(null); })
            .catch(e => setMessage(e instanceof Error ? e.message : String(e)));
        API.adminRooms()
            .then(d => setRooms(d.rooms ?? []))
            .catch(() => setRooms([]));
    }
    useEffect(load, []);

    async function scan() {
        setScanning(true);
        setMessage("Scanning…");
        try {
            const r = await API.adminScan();
            setMessage(`Scanned ${r.tracks} tracks, ${r.albums} albums.`);
            load();
        } catch (e) {
            setMessage(e instanceof Error ? e.message : String(e));
        } finally {
            setScanning(false);
        }
    }

    async function closeRoom(code: string) {
        if (!window.confirm(`Close room ${code}?`)) return;
        try {
            await API.adminCloseRoom(code);
            load();
        } catch (e) {
            setMessage(e instanceof Error ? e.message : String(e));
        }
    }

    if (data == null) return <span class="sand-text dim">Loading stats…</span>;

    const diskPct = data.disk_total
        ? Math.round((data.disk_used / data.disk_total) * 100)
        : 0;

    return (
        <div class="container admin-pane">
            <div class="table-wrap">
                <table class="sand-table">
                    <tbody>
                        {[
                            ["Users", data.users], ["Admins", data.admins], ["Tracks", data.tracks],
                            ["Albums", data.albums], ["Playlists", data.playlists], ["Plays", data.plays],
                            ["Queue", data.queue],
                        ].map(([label, value]) => (
                            <tr class="sand-table-row" key={String(label)}>
                                <td class="sand-table-cell"><span class="sand-text dim">{String(label)}</span></td>
                                <td class="sand-table-cell"><span class="sand-text">{String(value)}</span></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <h3>Requests by status</h3>
            <span class="sand-text dim">{Object.entries(data.requests ?? {}).map(([k, v]) => `${k}: ${v}`).join(", ") || "none"}</span>
            <h3>Disk</h3>
            <span class="sand-text dim">{`${(data.disk_used / 1e9).toFixed(1)} GB used of ${(data.disk_total / 1e9).toFixed(1)} GB (${diskPct}%) • ${(data.disk_free / 1e9).toFixed(1)} GB free`}</span>
            <h3>Active downloads</h3>
            <span class="sand-text dim">{`Queue length: ${data.queue ?? 0} • Running: ${Array.isArray(data.running) ? data.running.length : 0} • Rooms: ${data.rooms ?? 0}`}</span>
            <h3>Rooms</h3>
            {!rooms || rooms.length === 0 ? (
                <span class="sand-text dim">No active rooms.</span>
            ) : (
                rooms.map((r: any) => (
                    <div class="container req" key={r.code}>
                        <div class="container req-head">
                            <span class="sand-text">
                                {`${r.code} · host ${r.host ?? "?"}${r.track?.title ? ` · ${r.track.title}` : ""}`}
                            </span>
                            <button
                                type="button"
                                class="button sand-btn sand-btn--danger"
                                title="Close room"
                                aria-label={`Close room ${r.code}`}
                                onClick={() => closeRoom(r.code)}
                            >
                                <X size={14} />
                            </button>
                        </div>
                        <span class="sand-text dim">{`${r.listeners ?? "?"} listeners · ${r.playing ? "playing" : "paused"}`}</span>
                        <hr class="separator" />
                    </div>
                ))
            )}
            <div class="container section-head">
                <button
                    type="button"
                    class="button sand-btn sand-btn--primary"
                    disabled={scanning}
                    onClick={scan}
                >
                    <ScanLine size={18} /> {scanning ? "Scanning…" : "Scan library"}
                </button>
                <button
                    type="button"
                    class="button sand-btn sand-btn--secondary"
                    title="Refresh"
                    aria-label="Refresh overview"
                    onClick={load}
                >
                    <RefreshCw size={16} />
                </button>
            </div>
            {message && <span class="sand-text">{message}</span>}
        </div>
    );
}

/** Admin-only listening insight: always-on events, never a public feed. */
function Metrics() {
    const [data, setData] = useState<any>(null);
    const [history, setHistory] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);

    const load = () => {
        API.adminMetrics()
            .then(d => { setData(d); setError(null); })
            .catch(e => setError(e instanceof Error ? e.message : String(e)));
    };
    useEffect(load, []);

    async function openHistory(id: number) {
        try { setHistory(await API.adminHistory(id)); }
        catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    }

    return (
        <div class="container admin-pane">
            <SectionHead title="Listening metrics" refreshLabel="Refresh metrics" onRefresh={load} />
            <span class="sand-text dim">Always-on, admin-only. Skips, completions and seeks rank Faves; nothing here is public.</span>
            {error && <span class="sand-text error">{error}</span>}
            {!data ? <span class="sand-text dim">Loading metrics…</span> : (
                <>
                    <div class="table-wrap">
                        <table class="sand-table">
                            <tbody>
                                {[
                                    ["Events", data.events],
                                    ["Completion rate", `${Math.round((data.completion_rate ?? 0) * 100)}%`],
                                    ...Object.entries(data.by_event ?? {}).map(([k, v]) => [k, v]),
                                ].map(([label, value]) => (
                                    <tr class="sand-table-row" key={String(label)}>
                                        <td class="sand-table-cell"><span class="sand-text dim">{String(label)}</span></td>
                                        <td class="sand-table-cell"><span class="sand-text">{String(value)}</span></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <h3>Top tracks</h3>
                    <div class="table-wrap">
                        <table class="sand-table">
                            <tbody>
                                {(data.top_tracks ?? []).map((t: any) => (
                                    <tr class="sand-table-row" key={t.track_id}>
                                        <td class="sand-table-cell"><span class="sand-text">{t.title}</span></td>
                                        <td class="sand-table-cell"><span class="sand-text dim">{t.artist}</span></td>
                                        <td class="sand-table-cell"><span class="sand-text dim">{`${t.plays} plays · ${t.completions} done · ${t.skips} skips`}</span></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <h3>Listeners</h3>
                    <div class="table-wrap">
                        <table class="sand-table">
                            <tbody>
                                {(data.listeners ?? []).map((u: any) => (
                                    <tr class="sand-table-row" key={u.user_id}>
                                        <td class="sand-table-cell"><span class="sand-text">{u.username}</span></td>
                                        <td class="sand-table-cell"><span class="sand-text dim">{`${u.events} events · ${when(u.last_seen)}`}</span></td>
                                        <td class="sand-table-cell">
                                            <button
                                                type="button"
                                                class="button sand-btn sand-btn--secondary"
                                                title="View recent history"
                                                onClick={() => void openHistory(u.user_id)}
                                            >
                                                <FileText size={14} /> History
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {history && (
                        <>
                            <h3>{history.user?.username ?? "History"}</h3>
                            <div class="table-wrap">
                                <table class="sand-table">
                                    <tbody>
                                        {(history.events ?? []).map((e: any, i: number) => (
                                            <tr class="sand-table-row" key={`${e.ts}-${i}`}>
                                                <td class="sand-table-cell"><span class="sand-text dim">{when(e.ts)}</span></td>
                                                <td class="sand-table-cell"><span class="sand-text">{e.event}</span></td>
                                                <td class="sand-table-cell"><span class="sand-text dim">{`${e.title ?? e.track_id} · ${e.client ?? "?"}`}</span></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </>
            )}
        </div>
    );
}

/** Download requests with approve/reject/cancel/retry and the live log. */
function Requests() {
    const [rows, setRows] = useState<any[] | null>(null);
    const [log, setLog] = useState<{ id: number; text: string } | null>(null);
    const [error, setError] = useState<string | null>(null);

    function load() {
        API.adminRequests()
            .then(d => { setRows(d.requests ?? []); setError(null); })
            .catch(e => { setRows(r => r ?? []); setError(String(e)); });
    }
    useEffect(load, []);

    async function act(fn: () => Promise<unknown>) {
        setError(null);
        try { await fn(); load(); }
        catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    }

    return (
        <div class="container admin-pane">
            <SectionHead title="Requests" refreshLabel="Refresh requests" onRefresh={load} />
            {error && <span class="sand-text error">{error}</span>}
            {rows == null
                ? <span class="sand-text dim">Loading requests…</span>
                : rows.length == 0
                    ? <span class="sand-text dim">No requests.</span>
                    : rows.map(r => (
                        <div class="container req" key={r.id}>
                            <div class="container req-head">
                                <span class="sand-text req-url">
                                    {`#${r.id} · ${r.status}${r.running ? " (running)" : ""} · ${r.username ?? "?"} · ${r.url}`}
                                </span>
                                {(r.status == "pending" || r.status == "failed") && (
                                    <>
                                        <button type="button" class="button sand-btn sand-btn--secondary" title="Approve" aria-label="Approve" onClick={() => act(() => API.adminReqAction(r.id, "approve"))}><Check size={15} /></button>
                                        <button type="button" class="button sand-btn sand-btn--secondary" title="Reject" aria-label="Reject" onClick={() => act(() => API.adminReqAction(r.id, "reject"))}><Ban size={15} /></button>
                                    </>
                                )}
                                {(r.status == "approved" || r.status == "running") && (
                                    <button type="button" class="button sand-btn sand-btn--secondary" title="Cancel" aria-label="Cancel" onClick={() => act(() => API.adminReqCancel(r.id))}><Ban size={15} /></button>
                                )}
                                <button type="button" class="button sand-btn sand-btn--secondary" title="Retry" aria-label="Retry" onClick={() => act(() => API.adminReqRetry(r.id))}><RotateCcw size={15} /></button>
                                <button
                                    type="button"
                                    class="button sand-btn sand-btn--secondary"
                                    title="Show log"
                                    aria-label="Show log"
                                    onClick={() => API.adminRequestLog(r.id)
                                        .then(d => setLog({ id: r.id, text: d.log || "(empty)" }))
                                        .catch(e => setError(e instanceof Error ? e.message : String(e)))}
                                >
                                    <FileText size={15} />
                                </button>
                                <button
                                    type="button"
                                    class="button sand-btn sand-btn--danger"
                                    title="Delete"
                                    aria-label="Delete request"
                                    onClick={() => {
                                        if (window.confirm(`Delete request #${r.id}?`)) {
                                            act(() => API.adminReqDelete(r.id));
                                        }
                                    }}
                                >
                                    <Trash2 size={15} />
                                </button>
                            </div>
                            <span class="sand-text dim">
                                {`${when(r.created)}${r.elapsed ? ` · ${Math.round(r.elapsed)}s elapsed` : ""}${r.finished && r.status !== "running" ? ` · finished ${when(r.finished)}` : ""}`}
                            </span>
                            <hr class="separator" />
                        </div>
                    ))}
            {log != null && (
                <div class="container req-log-wrap">
                    <SectionHead title={`Log (request #${log.id})`}>
                        <button
                            type="button"
                            class="button sand-btn sand-btn--secondary"
                            title="Close log"
                            aria-label="Close log"
                            onClick={() => setLog(null)}
                        >
                            <X size={14} />
                        </button>
                    </SectionHead>
                    <pre class="log">{log.text}</pre>
                </div>
            )}
        </div>
    );
}

/** Accounts, with promote/demote and delete. */
function Users() {
    const [rows, setRows] = useState<any[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    function load() {
        API.adminUsers()
            .then(d => { setRows(d.users ?? []); setError(null); })
            .catch(e => { setRows(r => r ?? []); setError(String(e)); });
    }
    useEffect(load, []);

    async function act(fn: () => Promise<unknown>) {
        setError(null);
        try { await fn(); load(); }
        catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    }

    return (
        <div class="container admin-pane">
            <SectionHead title="Users" refreshLabel="Refresh users" onRefresh={load} />
            {error && <span class="sand-text error">{error}</span>}
            {rows == null
                ? <span class="sand-text dim">Loading users…</span>
                : rows.map(u => (
                    <div class="container user" key={u.id}>
                        <div class="container req-head">
                            <span class="sand-text req-url">{`${u.username}${u.is_admin ? " (admin)" : ""}`}</span>
                            <button
                                type="button"
                                class="button sand-btn sand-btn--secondary"
                                onClick={() => act(() => API.adminSetAdmin(u.id, !u.is_admin))}
                            >
                                {u.is_admin ? "Demote" : "Promote"}
                            </button>
                            <button
                                type="button"
                                class="button sand-btn sand-btn--danger"
                                title="Delete user"
                                aria-label={`Delete ${u.username}`}
                                onClick={() => {
                                    if (window.confirm(`Delete ${u.username}? This cannot be undone.`)) {
                                        act(() => API.adminDeleteUser(u.id));
                                    }
                                }}
                            >
                                <Trash2 size={15} />
                            </button>
                        </div>
                        <span class="sand-text dim">{u.email ?? "no email"}</span>
                        <span class="sand-text dim">{`${u.plays} plays · ${u.likes} likes · ${u.playlists} playlists · ${u.requests ?? 0} requests`}</span>
                        <hr class="separator" />
                    </div>
                ))}
        </div>
    );
}

/** Invite-code creation and revocation. */
function Invites() {
    const [rows, setRows] = useState<any[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [created, setCreated] = useState<string | null>(null);
    const [uses, setUses] = useState("1");
    const [hours, setHours] = useState("");
    const [note, setNote] = useState("");

    function load() {
        API.adminInviteCodes()
            .then(d => { setRows(d.codes ?? []); setError(null); })
            .catch(e => { setRows(r => r ?? []); setError(String(e)); });
    }
    useEffect(load, []);

    async function create() {
        setError(null);
        setCreated(null);
        try {
            const r = await API.adminCreateInvite({
                uses: Number(uses || 1),
                hours: Number(hours || 0),
                note,
            });
            setCreated(r.code);
            load();
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }

    return (
        <div class="container admin-pane">
            <SectionHead title="Invite codes" refreshLabel="Refresh invite codes" onRefresh={load} />
            <div class="container channel-form">
                <label class="container sand-field">
                    <span class="label">Uses</span>
                    <input class="sand-input" value={uses} onInput={(e) => setUses((e.target as HTMLInputElement).value)} />
                </label>
                <label class="container sand-field">
                    <span class="label">Expires in hours (0 = never)</span>
                    <input class="sand-input" value={hours} onInput={(e) => setHours((e.target as HTMLInputElement).value)} />
                </label>
                <label class="container sand-field">
                    <span class="label">Note</span>
                    <input class="sand-input" value={note} onInput={(e) => setNote((e.target as HTMLInputElement).value)} />
                </label>
                <button type="button" class="button sand-btn sand-btn--primary" onClick={create}>Create code</button>
            </div>
            {created && <span class="sand-text" style={{ userSelect: "text" }}>{`New code: ${created}`}</span>}
            {error && <span class="sand-text error">{error}</span>}
            {rows == null
                ? <span class="sand-text dim">Loading invite codes…</span>
                : rows.length == 0
                    ? <span class="sand-text dim">No invite codes.</span>
                    : rows.map(c => (
                        <div class="container" key={c.id}>
                            <div class="container req-head">
                                <span class="sand-text" style={{ userSelect: "text" }}>{c.code}</span>
                                {c.active
                                    ? (
                                        <button
                                            type="button"
                                            class="button sand-btn sand-btn--secondary"
                                            onClick={() => {
                                                if (window.confirm(`Revoke invite ${c.code}?`)) {
                                                    API.adminRevokeInvite(c.id)
                                                        .then(load)
                                                        .catch(e => setError(e instanceof Error ? e.message : String(e)));
                                                }
                                            }}
                                        >
                                            Revoke
                                        </button>
                                    )
                                    : <span class="sand-text dim">revoked</span>}
                            </div>
                            <span class="sand-text dim">{`${c.uses}/${c.max_uses} used${c.expired ? " · expired" : ""}${c.note ? " · " + c.note : ""}`}</span>
                            <span class="sand-text dim">{`created ${when(c.created)}`}</span>
                            <hr class="separator" />
                        </div>
                    ))}
        </div>
    );
}

/** All devices across accounts, with their last known playback. */
function AdminDevices() {
    const [rows, setRows] = useState<any[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    function load() {
        API.adminDevices()
            .then(d => { setRows(d.devices ?? []); setError(null); })
            .catch(e => { setRows(r => r ?? []); setError(String(e)); });
    }
    useEffect(load, []);

    return (
        <div class="container admin-pane">
            <SectionHead title="All devices" refreshLabel="Refresh devices" onRefresh={load} />
            {error && <span class="sand-text error">{error}</span>}
            {rows == null
                ? <span class="sand-text dim">Loading devices…</span>
                : rows.length === 0
                    ? <span class="sand-text dim">No devices have signed in.</span>
                    : rows.map(d => (
                        <div class="container user" key={d.id}>
                            <div class="container req-head">
                                <MonitorSmartphone size={15} />
                                <span class="sand-text">{d.name || d.device_hash || `Device ${d.id}`}</span>
                                <span class="sand-text dim">{d.username}</span>
                                {d.is_active ? <span class="sand-text">active</span> : <span class="sand-text dim">inactive</span>}
                            </div>
                            <span class="sand-text dim">{`${d.ip || "?"} · last seen ${when(d.last_seen)}`}</span>
                            {d.current_track_id && (
                                <span class="sand-text dim">
                                    {`Playing track #${d.current_track_id} at ${Math.round(d.current_position || 0)}s${d.current_paused ? " (paused)" : ""}`}
                                </span>
                            )}
                            <hr class="separator" />
                        </div>
                    ))}
        </div>
    );
}

/** Bot control channels: list, bind and unbind. */
function Channels() {
    const [rows, setRows] = useState<any[]>([]);
    const [configured, setConfigured] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [platform, setPlatform] = useState("discord");
    const [channelId, setChannelId] = useState("");
    const [guildId, setGuildId] = useState("");
    const [mode, setMode] = useState("control");

    function load() {
        API.channels(true)
            .then(d => { setRows(d.channels ?? []); setConfigured(!!d.configured); setError(null); })
            .catch(e => { setRows([]); setError(String(e)); });
    }
    useEffect(load, []);

    async function bind() {
        setError(null);
        try {
            await API.bindChannel({
                platform,
                channel_id: channelId.trim(),
                guild_id: guildId.trim(),
                mode,
            });
            setChannelId("");
            load();
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }

    async function unbind(id: number) {
        if (!window.confirm("Unbind this channel?")) return;
        try { await API.unbindChannel(id); load(); }
        catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    }

    return (
        <div class="container admin-pane">
            <SectionHead title="Music control channels" refreshLabel="Refresh channels" onRefresh={load} />
            <span class="sand-text dim">
                {configured
                    ? "The bot is configured. Run /setmusicchannel in Discord or bind a channel below."
                    : "The bot token is not configured on this server."}
            </span>
            {error && <span class="sand-text error">{error}</span>}
            <div class="container channel-form">
                <label class="container sand-field">
                    <span class="label">Platform</span>
                    <input class="sand-input" value={platform} onInput={(e) => setPlatform((e.target as HTMLInputElement).value)} />
                </label>
                <label class="container sand-field">
                    <span class="label">Channel ID</span>
                    <input class="sand-input" value={channelId} placeholder="1234567890" onInput={(e) => setChannelId((e.target as HTMLInputElement).value)} />
                </label>
                <label class="container sand-field">
                    <span class="label">Guild ID (optional)</span>
                    <input class="sand-input" value={guildId} onInput={(e) => setGuildId((e.target as HTMLInputElement).value)} />
                </label>
                <label class="container sand-field">
                    <span class="label">Mode</span>
                    <input class="sand-input" value={mode} onInput={(e) => setMode((e.target as HTMLInputElement).value)} />
                </label>
                <button
                    type="button"
                    class="button sand-btn sand-btn--primary"
                    disabled={!channelId.trim()}
                    onClick={bind}
                >
                    <Radio size={15} /> Bind
                </button>
            </div>
            {rows.length === 0
                ? <span class="sand-text dim">No channels bound.</span>
                : rows.map(ch => (
                    <div class="container user" key={ch.id}>
                        <div class="container req-head">
                            <span class="sand-text">{`${ch.platform} · ${ch.channel_id}`}</span>
                            <span class="sand-text dim">{ch.mode}</span>
                            <button
                                type="button"
                                class="button sand-btn sand-btn--danger"
                                onClick={() => unbind(ch.id)}
                            >
                                <X size={14} /> Unbind
                            </button>
                        </div>
                        {ch.state && (
                            <span class="sand-text dim">{JSON.stringify(ch.state).slice(0, 240)}</span>
                        )}
                        <hr class="separator" />
                    </div>
                ))}
        </div>
    );
}

/** Metadata enrichment and lyrics backfill progress. */
function EnrichLyrics() {
    const [enrich, setEnrich] = useState<any>(null);
    const [lyrics, setLyrics] = useState<any>(null);
    const [message, setMessage] = useState<string | null>(null);

    function load() {
        API.adminEnrich().then(setEnrich).catch(e => setMessage(String(e)));
        API.adminLyrics().then(setLyrics).catch(() => setLyrics(null));
    }
    useEffect(load, []);

    async function start(mode: "enrich" | "enrich-force" | "lyrics") {
        setMessage(`Starting ${mode}…`);
        try {
            if (mode === "lyrics") {
                const r = await API.startLyrics();
                setMessage(r.started ? "Lyrics backfill started." : "Lyrics job is already running.");
            } else {
                await API.startEnrich(mode === "enrich-force");
                setMessage("Metadata enrichment queued.");
            }
            load();
        } catch (e) {
            setMessage(e instanceof Error ? e.message : String(e));
        }
    }

    return (
        <div class="container admin-pane">
            <SectionHead title="Metadata & lyrics" refreshLabel="Refresh status" onRefresh={load} />
            {message && <span class="sand-text">{message}</span>}
            <div class="container">
                <h3>YouTube enrichment</h3>
                {enrich ? (
                    <span class="sand-text dim">{`${enrich.linked ?? 0}/${enrich.total ?? 0} linked · ${enrich.fetched ?? 0} fetched · ${enrich.pending ?? 0} pending`}</span>
                ) : <span class="sand-text dim">Status unavailable.</span>}
                <div class="container section-buttons">
                    <button type="button" class="button sand-btn sand-btn--secondary" onClick={() => start("enrich")}>
                        <Sparkles size={15} /> Enrich pending
                    </button>
                    <button type="button" class="button sand-btn sand-btn--secondary" onClick={() => start("enrich-force")}>
                        <RotateCcw size={15} /> Re-check all
                    </button>
                </div>
            </div>
            <hr class="separator" />
            <div class="container">
                <h3>Lyrics</h3>
                {lyrics ? (
                    <span class="sand-text dim">{JSON.stringify(lyrics).slice(0, 300)}</span>
                ) : <span class="sand-text dim">Lyrics status unavailable.</span>}
                <button type="button" class="button sand-btn sand-btn--secondary" onClick={() => start("lyrics")}>
                    <FileText size={15} /> Fetch missing lyrics
                </button>
            </div>
        </div>
    );
}
