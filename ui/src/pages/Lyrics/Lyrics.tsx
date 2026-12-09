import { useLocation } from "preact-iso";
import { LyricsPane } from "../../components/LyricsPane/LyricsPane";

export function LyricsPage() {
    const loc = useLocation();
    return <LyricsPane onClose={() => loc.route("/")} />;
}
