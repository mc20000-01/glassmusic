import { useEffect, useState } from "preact/hooks";
import { useSignal } from "@preact/signals";
import {
    Container, FormalInput, Header3, IconButton, Input, Seperator,
    SelectBox, Text, TextIconButton,
} from "flufi-ui/components";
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
    const raw = useSignal("");
    const cwd = useSignal("data");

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
        const command = raw.value.trim();
        if (!command || busy) return;
        const confirmed = window.confirm(
            `Run this raw command on the server?\n\n${command}\n\n` +
            `It runs directly in the ${cwd.value} folder, with no shell, a 5s ` +
            `timeout and an audit entry. Raw shell is DISABLED BY DEFAULT and ` +
            `only exists when the server operator set MCMUSIC_ADMIN_SHELL=1. ` +
            `It can change or delete server files — continue only if you are authorised.`
        );
        if (confirmed) void execute("admin/terminal/shell", { command, args: [], cwd: cwd.value });
    }

    return (
        <Container extra_gap>
            <Container horizontal centered_y class="section-head">
                <Header3>Terminal</Header3>
                <IconButton title="Refresh terminal status" onClick={load}><RefreshCw size={15} /></IconButton>
            </Container>
            {error && <Text class="error" content={error} />}
            {status ? (
                <Text dim content={`Raw shell: ${status.enabled
                    ? "enabled by server operator"
                    : "disabled by default"} · default cwd ${status.cwd || "?"}`} />
            ) : <Text dim content="Loading terminal status…" />}

            <Header3>Safe commands</Header3>
            <Text dim content="Fixed server-side commands. No shell, no arbitrary arguments." />
            <Container horizontal wrap class="section-buttons">
                {(status?.allowlist ?? []).map(name => (
                    <TextIconButton
                        key={name}
                        variant="panel"
                        title={DESCRIPTIONS[name] ?? name}
                        disabled={busy}
                        onClick={() => void execute("admin/terminal/run", { command: name, args: [] })}
                    >
                        <Play size={14} /> {name}
                    </TextIconButton>
                ))}
            </Container>
            {status && status.allowlist.length === 0 && (
                <Text dim content="No allowlisted commands reported by the server." />
            )}

            {status?.enabled && (
                <>
                    <Seperator />
                    <Container horizontal centered_y class="section-head">
                        <ShieldAlert size={16} />
                        <Header3>Raw command (operator only)</Header3>
                    </Container>
                    <Text class="error" content={"WARNING: raw execution is opt-in and " +
                        "audit-logged. Commands run without a shell in the selected " +
                        "folder only; shell metacharacters are refused. Use with care."} />
                    <Container horizontal wrap class="channel-form">
                        <FormalInput label="Working folder">
                            <SelectBox
                                options={CWD_OPTIONS}
                                value={cwd}
                                onChange={value => { cwd.value = value ?? "data"; }}
                            />
                        </FormalInput>
                        <FormalInput label="Raw command">
                            <Input value={raw} placeholder="ls -la" />
                        </FormalInput>
                        <TextIconButton
                            variant="danger-subtle"
                            disabled={busy || !raw.value.trim()}
                            onClick={runRaw}
                        >
                            <TerminalIcon size={15} /> Run raw command
                        </TextIconButton>
                    </Container>
                </>
            )}

            <Header3>Output</Header3>
            {/* Literal command output needs a pre; no flufi component renders it. */}
            <pre class="log">{output || "(no output)"}</pre>
        </Container>
    )
}
