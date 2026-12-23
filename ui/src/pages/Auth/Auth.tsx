/** Local sign-in / registration. Authentication is a cookie session on the
 *  Flask server, so there is nothing to persist client-side afterwards.
 *
 *  Deliberately plain: one column, no card, no accent colour.
 *  Rebuilt on native sandUI primitives.
 */
import { useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { Link2, MessageCircle } from "lucide-preact";

import "./style.css";
import { identityChanged, login, register } from "../../common/auth";

export function AuthPage() {
    const loc = useLocation();
    const [mode, setMode] = useState<"login" | "register">("login");
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [invite, setInvite] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    async function submit() {
        setError(null);
        setBusy(true);
        try {
            if (mode == "login") {
                await login(username, password);
            } else {
                await register({
                    username,
                    password,
                    invite: invite.trim() || undefined,
                });
            }
            loc.route("/");
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(false);
        }
    }

    return (
        <main class="content-auth auth centered">
            <div class="container auth-box">
                <h1 class="auth-word">glassmusic</h1>
                <span class="sand-text dim">{mode == "login" ? "Sign in." : "Create an account."}</span>
                {identityChanged.value && (
                    <span class="sand-text dim">
                        Your session ended because the signed-in account changed. Please sign in again.
                    </span>
                )}

                <label class="container formal-input sand-field">
                    <span class="label">Email or username</span>
                    <input
                        class="sand-input"
                        value={username}
                        autoComplete="username"
                        onInput={(e) => setUsername((e.target as HTMLInputElement).value)}
                    />
                </label>

                <label class="container formal-input sand-field">
                    <span class="label">Password</span>
                    <input
                        class="sand-input"
                        type="password"
                        value={password}
                        autoComplete={mode == "login" ? "current-password" : "new-password"}
                        onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
                    />
                </label>

                {mode == "register" && (
                    <label class="container formal-input sand-field">
                        <span class="label">Invite code</span>
                        <input
                            class="sand-input"
                            value={invite}
                            onInput={(e) => setInvite((e.target as HTMLInputElement).value)}
                        />
                    </label>
                )}

                {error && <span class="sand-text error">{error}</span>}

                <button
                    type="button"
                    class="button sand-btn sand-btn--primary"
                    disabled={busy || username.trim() == "" || password == ""}
                    onClick={submit}
                >
                    {busy ? "..." : mode == "login" ? "Sign in" : "Create account"}
                </button>

                {mode == "login" && (
                    <button
                        type="button"
                        class="button sand-btn sand-btn--ghost"
                        onClick={() => { loc.route("/forgot"); setError(null); }}
                    >
                        <span class="sand-text dim">Forgot password?</span>
                    </button>
                )}

                <button
                    type="button"
                    class="button sand-btn sand-btn--ghost"
                    onClick={() => { setMode(mode == "login" ? "register" : "login"); setError(null); }}
                >
                    <span class="sand-text dim">
                        {mode == "login" ? "Create an account" : "Back to sign in"}
                    </span>
                </button>

                <div class="auth-divider"><span>or</span></div>

                <a
                    class="button sand-btn sand-btn--secondary rotur-login"
                    href="/api/auth/rotur/authorize?next=%2F"
                >
                    <Link2 size={16} /> Sign in with Rotur
                </a>
                <span class="sand-text dim rotur-note">
                    Use Rotur to sign in, or link it to an existing account in Settings.
                </span>

                <a
                    class="button sand-btn sand-btn--secondary rotur-login"
                    href="/api/auth/discord/authorize?next=%2F"
                >
                    <MessageCircle size={16} /> Sign in with Discord
                </a>
                <span class="sand-text dim rotur-note">
                    Use Discord to sign in, or link it to an existing account in Settings.
                </span>
            </div>
        </main>
    );
}
