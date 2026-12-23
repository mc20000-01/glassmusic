import { useEffect, useState } from "preact/hooks";
import { Play, RefreshCw, ShieldAlert, Terminal as TerminalIcon } from "lucide-preact";

type Status = { enabled: boolean; allowlist: string[]; cwd: string };

const DESCRIPTIONS: Record<string, string> = {
    scan: "Rescan the music folder into the library.",
    "import-status": "ZIP import cache and link counts.",
    "requests-status": "Download requests by status.",
    stats: "Library and account counts.",
};

const CWD_OPTIONS = [
    { value: "data", label: "data" },
    { value: "music", label: "music" },
];

function message(e: unknown): string {
    return e instanceof Error ? e.message : String(e);
}

/** Local JSON helper: the shared API module has no public generic request. */
async function api(path: string, method: string, body?: unknown): Promise<Record<string, any>> {
    const res = await fetch(`/api/${path}`, {
        method,
        credentials: "same-origin",
        headers: body === undefined ? undefined : { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(String(data.error || `${method} ${path} → HTTP ${res.status}`));
    return data;
}

/** Admin terminal: fixed safe commands, plus raw argv only when the server opts in. */
export function Terminal() {
    const [status, setStatus] = useState<Status | null>(null);
    const [output, setOutput] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [raw, setRaw] = useState("");
    const [cwd, setCwd] = useState("data");

    function load() {
        api("admin/terminal/status", "GET")
            .then(d => {
                setStatus({
                    enabled: !!d.enabled,
                    allowlist: Array.isArray(d.allowlist) ? d.allowlist.map(name => String(name)) : [],
                    cwd: String(d.cwd ?? ""),
                });
                setError(null);
            })
            .catch(e => setError(message(e)));
    }
    useEffect(load, []);

    async function execute(path: string, payload: Record<string, unknown>) {
        setBusy(true);
        setError(null);
        try {
            const d = await api(path, "POST", payload);
            const lines = [
                d.command ? `$ ${String(d.command)}` : "",
                String(d.output ?? ""),
                d.exit_code == null ? "" : `[exit ${String(d.exit_code)}]`,
            ].filter(Boolean);
            setOutput(lines.join("\n") || "(no output)");
        } catch (e) {
            setOutput("");
            setError(message(e));
        } finally {
            setBusy(false);
        }
    }

    function runRaw() {
        const command = raw.trim();
        if (!command || busy) return;
        const confirmed = window.confirm(
            `Run this raw command on the server?\n\n${command}\n\n` +
            `It runs directly in the ${cwd} folder, with no shell, a 5s ` +
            `timeout and an audit entry. Raw shell is DISABLED BY DEFAULT and ` +
            `only exists when the server operator set GLASSMUSIC_ADMIN_SHELL=1. ` +
            `It can change or delete server files — continue only if you are authorised.`
        );
        if (confirmed) void execute("admin/terminal/shell", { command, args: [], cwd });
    }

    return (
        <div class="container admin-pane">
            <div class="container section-head">
                <h3>Terminal</h3>
                <button
                    type="button"
                    class="button sand-btn sand-btn--secondary"
                    title="Refresh terminal status"
                    aria-label="Refresh terminal status"
                    onClick={load}
                >
                    <RefreshCw size={15} />
                </button>
            </div>
            {error && <span class="sand-text error">{error}</span>}
            {status ? (
                <span class="sand-text dim">
                    {`Raw shell: ${status.enabled
                        ? "enabled by server operator"
                        : "disabled by default"} · default cwd ${status.cwd || "?"}`}
                </span>
            ) : <span class="sand-text dim">Loading terminal status…</span>}

            <h3>Safe commands</h3>
            <span class="sand-text dim">Fixed server-side commands. No shell, no arbitrary arguments.</span>
            <div class="container section-buttons">
                {(status?.allowlist ?? []).map(name => (
                    <button
                        key={name}
                        type="button"
                        class="button sand-btn sand-btn--secondary"
                        title={DESCRIPTIONS[name] ?? name}
                        disabled={busy}
                        onClick={() => void execute("admin/terminal/run", { command: name, args: [] })}
                    >
                        <Play size={14} /> {name}
                    </button>
                ))}
            </div>
            {status && status.allowlist.length === 0 && (
                <span class="sand-text dim">No allowlisted commands reported by the server.</span>
            )}

            {status?.enabled && (
                <>
                    <hr class="separator" />
                    <div class="container section-head">
                        <ShieldAlert size={16} />
                        <h3>Raw command (operator only)</h3>
                    </div>
                    <span class="sand-text error">
                        {"WARNING: raw execution is opt-in and " +
                            "audit-logged. Commands run without a shell in the selected " +
                            "folder only; shell metacharacters are refused. Use with care."}
                    </span>
                    <div class="container channel-form">
                        <label class="container sand-field">
                            <span class="label">Working folder</span>
                            <select
                                class="sand-select"
                                value={cwd}
                                onChange={(e) => setCwd((e.target as HTMLSelectElement).value || "data")}
                            >
                                {CWD_OPTIONS.map(o => (
                                    <option key={o.value} value={o.value}>{o.label}</option>
                                ))}
                            </select>
                        </label>
                        <label class="container sand-field">
                            <span class="label">Raw command</span>
                            <input
                                class="sand-input"
                                value={raw}
                                placeholder="ls -la"
                                onInput={(e) => setRaw((e.target as HTMLInputElement).value)}
                            />
                        </label>
                        <button
                            type="button"
                            class="button sand-btn sand-btn--danger"
                            disabled={busy || !raw.trim()}
                            onClick={runRaw}
                        >
                            <TerminalIcon size={15} /> Run raw command
                        </button>
                    </div>
                </>
            )}

            <h3>Output</h3>
            <pre class="log">{output || "(no output)"}</pre>
        </div>
    );
}
