import { useLocation } from "preact-iso";
import { LyricsPane } from "../../components/LyricsPane/LyricsPane";

export function LyricsPage() {
    const loc = useLocation();
    return (
        <main class="content-lyrics">
            <LyricsPane onClose={() => loc.route("/")} />
        </main>
    );
}
