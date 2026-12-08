/** 403 page shown when the account may not use the client.
 *  Rebuilt on native sandUI primitives.
 */
import { logout } from "../../common/auth";

import "./style.css";

export function NotAllowedPage() {
    return (
        <main class="content-not-allowed not-allowed centered">
            <h1>Access Denied</h1>
            <span class="sand-text">
                {`You have been denied access to the music server (${window.location.hostname}).`}
            </span>
            <div class="container actions">
                <button type="button" class="button sand-btn sand-btn--secondary" onClick={() => { logout(); }}>
                    Log out
                </button>
                <button type="button" class="button sand-btn sand-btn--secondary" onClick={() => { window.location.reload(); }}>
                    Refresh
                </button>
            </div>
        </main>
    );
}
