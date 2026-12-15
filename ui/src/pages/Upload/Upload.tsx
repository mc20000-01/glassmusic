/** "Add music": submit a YouTube or direct audio/ZIP link. Admins get it
 *  started immediately, everyone else queues it for approval.
 *  Rebuilt on native sandUI primitives.
 */
import { useEffect, useState } from "preact/hooks";
import { CloudUpload } from "lucide-preact";
import { API, refreshLibrary } from "../../common/net/api";

import "./style.css";

type Request = { id: number; url: string; status: string };

const DIRECT_EXTS = [".mp3", ".m4a", ".aac", ".opus", ".flac", ".wav", ".webm", ".ogg", ".zip"];

/** YouTube links plus direct HTTPS audio/ZIP links, matching the server. */
function isMusicLink(value: string): boolean {
    try {
        const url = new URL(value);
        if (url.protocol !== "https:" || !url.hostname || url.username || url.password) {
            return false;
        }
        if (/(^|\.)youtube\.com$/.test(url.hostname) || /(^|\.)youtu\.be$/.test(url.hostname)) {
            return true;
        }
        const path = decodeURIComponent(url.pathname).toLowerCase();
        return DIRECT_EXTS.some(ext => path.endsWith(ext));
    } catch {
        return false;
    }
}

function statusLabel(status: string): string {
    switch (status) {
        case "pending": return "Waiting for approval";
        case "running": return "Downloading…";
        case "done": return "Finished";
        case "failed": return "Failed";
        case "rejected": return "Rejected";
        case "approved": return "Approved";
        default: return status;
    }
}

export function UploadPage() {
    const [url, setUrl] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState<string | null>(null);
    const [sending, setSending] = useState(false);
    const [requests, setRequests] = useState<Request[] | null>(null);

    function loadRequests() {
        API.requests()
            .then(d => setRequests(d.requests ?? []))
            .catch(() => setRequests(r => r ?? []));
    }

    useEffect(() => { loadRequests(); }, []);

    // Pending downloads change status on the server; poll while any are still
    // in flight so the list does not sit at "queued" forever.
    useEffect(() => {
        if (!requests?.some(r => r.status == "pending" || r.status == "queued" || r.status == "running")) {
            return;
        }
        const timer = setInterval(loadRequests, 15000);
        return () => clearInterval(timer);
    }, [requests]);

    async function submit() {
        const link = url.trim();
        setError(null);
        setSent(null);
        if (link == "") return;
        if (!isMusicLink(link)) {
            setError("Please paste an https YouTube link or a direct https .mp3, audio or .zip link.");
            return;
        }

        setSending(true);
        try {
            const res = await API.requestDownload(link);
            setSent(res.status == "running"
                ? "Got it — downloading now. Check Requests below for progress."
                : "Request sent. An admin will review it, then it’ll download automatically.");
            setUrl("");
            refreshLibrary();
            loadRequests();
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setSending(false);
        }
    }

    return (
        <main class="content-upload upload">
            <div class="container">
                <h2>Add music</h2>
                <span class="sand-text dim">Add a YouTube link, audio file or ZIP of tracks.</span>
                <label class="container sand-field">
                    <span class="label">YouTube, MP3 or ZIP link</span>
                    <input
                        class="sand-input"
                        value={url}
                        placeholder="https://…/album.zip"
                        onInput={(e) => setUrl((e.target as HTMLInputElement).value)}
                        onKeyDown={(e) => {
                            if ((e as KeyboardEvent).key === "Enter") submit();
                        }}
                    />
                </label>
                {error && <span class="error status-line" role="status">{error}</span>}
                {sent && <span class="sand-text">{sent}</span>}
                <button
                    type="button"
                    class="button sand-btn sand-btn--primary upload-submit"
                    disabled={sending || url.trim() == ""}
                    onClick={submit}
                >
                    <CloudUpload size={20} /> {sending ? "Sending…" : "Request download"}
                </button>

                <h2>Your requests</h2>
                <div class="container upload-requests">
                    {requests == null
                        ? <span class="sand-text dim">Loading requests…</span>
                        : requests.length == 0
                            ? <span class="sand-text dim">No requests yet. Paste a link above to add something.</span>
                            : requests.map(r => (
                                <div class="container upload-request" key={r.id}>
                                    <span class="sand-text req-url">{`#${r.id} · ${r.url}`}</span>
                                    <span class="sand-text dim req-status">{statusLabel(r.status)}</span>
                                </div>
                            ))}
                </div>
            </div>
        </main>
    );
}
