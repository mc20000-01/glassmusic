import { useState } from "preact/hooks";
import { useSignal } from "@preact/signals";
import {
    Container, Content, FormalInput, Header2, Text, TextIconButton, Textarea,
} from "flufi-ui/components";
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

/** Ideas and suggestions: one short, plain-text note sent to the server. */
export function IdeasPage() {
    const idea = useSignal("");
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState(false);
    const [sending, setSending] = useState(false);

    async function submit() {
        const text = idea.peek().trim();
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
            idea.value = "";
            setSent(true);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setSending(false);
        }
    }

    return (
        <Content class="ideas" wrapped>
            <Container extra_gap>
                <Header2>Ideas &amp; suggestions</Header2>
                <Text dim content="Have an idea for mcmusic? Tell us what would make it better." />

                <FormalInput label="Your idea">
                    <Textarea
                        value={idea}
                        rows={7}
                        class="idea-text"
                        onInput={(value: string) => {
                            idea.value = value;
                            setSent(false);
                            setError(null);
                        }}
                    />
                </FormalInput>

                <Container horizontal centered_y wrap class="idea-actions">
                    <TextIconButton
                        variant="accent"
                        disabled={sending || idea.value.trim() == ""}
                        onClick={submit}
                    >
                        <Send size={16} /> {sending ? "Sending…" : "Send idea"}
                    </TextIconButton>
                    <Text
                        dim
                        class="idea-count"
                        content={`${idea.value.length}/${MAX_IDEA_CHARS}`}
                    />
                </Container>

                {error && <span class="error status-line" role="status">{error}</span>}
                {sent && <span class="status status-line" role="status">Thanks — your idea was saved.</span>}

                <Text
                    dim
                    class="idea-note"
                    content="Ideas are stored locally on the server in userideas.md. They are not public, and nothing you write is executed."
                />
            </Container>
        </Content>
    );
}
