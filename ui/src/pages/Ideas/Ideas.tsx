/** Ideas and suggestions: one short, plain-text note sent to the server.
 *  Rebuilt on native sandUI primitives.
 */
import { useState } from "preact/hooks";
import { Send } from "lucide-preact";

import "./style.css";

const MAX_IDEA_CHARS = 2000;

async function postIdea(text: string) {
    const res = await fetch("/api/ideas", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
}

export function IdeasPage() {
    const [idea, setIdea] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState(false);
    const [sending, setSending] = useState(false);

    async function submit() {
        const text = idea.trim();
        setError(null);
        setSent(false);
        if (!text) {
            setError("Write an idea first.");
            return;
        }
        if (text.length > MAX_IDEA_CHARS) {
            setError(`Please keep ideas to ${MAX_IDEA_CHARS} characters or fewer.`);
            return;
        }

        setSending(true);
        try {
            await postIdea(text);
            setIdea("");
            setSent(true);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setSending(false);
        }
    }

    return (
        <main class="content-ideas ideas">
            <div class="container">
                <h2>Ideas &amp; suggestions</h2>
                <span class="sand-text dim">Have an idea for mcmusic? Tell us what would make it better.</span>

                <label class="container sand-field">
                    <span class="label">Your idea</span>
                    <textarea
                        class="sand-textarea idea-text"
                        rows={7}
                        value={idea}
                        onInput={(e) => {
                            setIdea((e.target as HTMLTextAreaElement).value);
                            setSent(false);
                            setError(null);
                        }}
                    />
                </label>

                <div class="container idea-actions">
                    <button
                        type="button"
                        class="button sand-btn sand-btn--primary"
                        disabled={sending || idea.trim() == ""}
                        onClick={submit}
                    >
                        <Send size={16} /> {sending ? "Sending…" : "Send idea"}
                    </button>
                    <span class="sand-text dim idea-count">{`${idea.length}/${MAX_IDEA_CHARS}`}</span>
                </div>

                {error && <span class="error status-line" role="status">{error}</span>}
                {sent && <span class="status status-line" role="status">Thanks — your idea was saved.</span>}

                <span class="sand-text dim idea-note">
                    Ideas are stored locally on the server in userideas.md. They are not public, and nothing you write is executed.
                </span>
            </div>
        </main>
    );
}
