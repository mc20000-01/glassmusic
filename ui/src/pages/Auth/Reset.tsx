/** Password reset: request a link, then spend the token from the email.
 *  Rebuilt on native sandUI primitives.
 */
import { useEffect, useState } from "preact/hooks";
import { useLocation } from "preact-iso";

import "./style.css";
import { API } from "../../common/net/api";

export function ResetPage() {
    const loc = useLocation();
    const token = String(loc.query.token ?? "");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [valid, setValid] = useState<boolean | null>(token ? null : true);

    useEffect(() => {
        if (!token) return;
        setValid(null);
        API.checkReset(token)
            .then(() => setValid(true))
            .catch(e => {
                setValid(false);
                setError(e instanceof Error ? e.message : String(e));
            });
    }, [token]);

    async function submit() {
        setError(null);
        setNotice(null);
        setBusy(true);
        try {
            if (token) {
                await API.confirmReset(token, password);
                setNotice("Password updated. Sign in with your new password.");
                setTimeout(() => loc.route("/auth"), 1500);
            } else {
                const res = await API.requestReset(email);
                setNotice(res.mail
                    ? "If that address has an account, a reset link is on its way."
                    : "Reset mail is not configured on this server.");
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(false);
        }
    }

    return (
        <main class="content-auth auth centered">
            <div class="container auth-box">
                <span class="sand-text auth-word">glassmusic</span>
                <span class="sand-text dim">
                    {token ? "Choose a new password." : "Reset your password."}
                </span>

                {token ? (
                    <>
                        {valid === null && <span class="sand-text dim">Checking your reset link…</span>}
                        {valid === false && (
                            <>
                                <span class="sand-text error">
                                    {error ?? "This reset link is invalid or has expired."}
                                </span>
                                <button
                                    type="button"
                                    class="button sand-btn sand-btn--ghost"
                                    onClick={() => loc.route("/forgot")}
                                >
                                    <span class="sand-text dim">Ask for a new link</span>
                                </button>
                            </>
                        )}
                        {valid === true && (
                            <>
                                <label class="container formal-input sand-field">
                                    <span class="label">New password</span>
                                    <input
                                        class="sand-input"
                                        type="password"
                                        value={password}
                                        placeholder="at least 6 characters"
                                        autoComplete="new-password"
                                        onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
                                    />
                                </label>
                                {error && <span class="sand-text error">{error}</span>}
                                {notice && <span class="sand-text dim">{notice}</span>}
                                <button
                                    type="button"
                                    class="button sand-btn sand-btn--primary"
                                    disabled={busy || password.length < 6}
                                    onClick={submit}
                                >
                                    {busy ? "..." : "Set new password"}
                                </button>
                            </>
                        )}
                    </>
                ) : (
                    <>
                        <span class="sand-text dim">Enter the email address on your account.</span>
                        <label class="container formal-input sand-field">
                            <span class="label">Email</span>
                            <input
                                class="sand-input"
                                type="email"
                                value={email}
                                autoComplete="email"
                                onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
                            />
                        </label>
                        {error && <span class="sand-text error">{error}</span>}
                        {notice && <span class="sand-text dim">{notice}</span>}
                        <button
                            type="button"
                            class="button sand-btn sand-btn--primary"
                            disabled={busy || email.trim() == ""}
                            onClick={submit}
                        >
                            {busy ? "..." : "Send reset link"}
                        </button>
                    </>
                )}

                <button
                    type="button"
                    class="button sand-btn sand-btn--ghost"
                    onClick={() => loc.route("/auth")}
                >
                    <span class="sand-text dim">Back to sign in</span>
                </button>
            </div>
        </main>
    );
}
