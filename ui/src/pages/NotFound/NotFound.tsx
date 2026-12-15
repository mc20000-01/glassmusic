/** 404 page for unknown routes.
 *  Rebuilt on native sandUI primitives.
 */
import "./style.css";

export function NotFoundPage() {
    return (
        <main class="content-not-found not-found centered">
            <h1>Page not found</h1>
            <span class="sand-text">This page doesn’t exist. Head back home and keep listening.</span>
            <a class="button sand-btn sand-btn--primary" href="/">Go home</a>
        </main>
    );
}
