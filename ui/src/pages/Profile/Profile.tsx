/** Public listening: a directory of what people are playing, and the
 *  per-user profile page the directory cards link to.
 *  Rebuilt on native sandUI primitives.
 */
import { useEffect, useState } from "preact/hooks";
import type { RoutePropsForPath } from "preact-iso";
import { Headphones, UserRound } from "lucide-preact";
import { API, fallbackCover } from "../../common/net/api";
import type { PublicListening, PublicNow } from "../../common/net/types";
import { CoverArt } from "../../components/Library/CoverArt";
import { UserPfp } from "../../components/User/Pfp";

import "./style.css";

function fmtPosition(seconds: number, duration?: number): string {
    const s = Math.max(0, Math.floor(seconds || 0));
    const m = Math.floor(s / 60);
    const tail = `${String(s % 60).padStart(2, "0")}`;
    return duration ? `${m}:${tail} / ${fmt(duration)}` : `${m}:${tail}`;
}
function fmt(seconds: number): string {
    const s = Math.max(0, Math.floor(seconds || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function ListenersPage() {
    const [data, setData] = useState<PublicListening | null>(null);
    const [error, setError] = useState<string | null>(null);

    function load() {
        API.publicListening()
            .then(d => { setData(d); setError(null); })
            .catch(e => { setError(String(e)); setData({ ok: false, users: [], base_url: "", now: 0 }); });
    }
    useEffect(load, []);

    return (
        <main class="content-profile profile-page">
            <div class="container">
                <div class="container profile-head">
                    <Headphones size={20} aria-hidden="true" />
                    <h2>Listening now</h2>
                </div>
                <span class="sand-text dim">Public listening rooms from this server. Profiles show the current track in real time.</span>
                {error && <span class="sand-text error">{error}</span>}
                {data == null ? (
                    <span class="sand-text dim">Loading listeners…</span>
                ) : (() => {
                    const users = data.users ?? [];
                    if (users.length === 0) {
                        return <span class="sand-text dim">Nobody is listening publicly right now.</span>;
                    }
                    const listening = users.filter(u => u.listening);
                    const idle = users.filter(u => !u.listening);
                    return (
                        <>
                            {listening.length > 0 && (
                                <div class="container">
                                    <h3>Now playing</h3>
                                    <div class="container listener-grid">
                                        {listening.map(u => <ListenerCard key={u.username} user={u} />)}
                                    </div>
                                </div>
                            )}
                            {idle.length > 0 && (
                                <div class="container">
                                    <h3>Recently here</h3>
                                    <div class="container listener-chips">
                                        {idle.map(u => (
                                            <a
                                                key={u.username}
                                                class="button sand-btn sand-btn--secondary"
                                                href={`/u/${encodeURIComponent(u.username)}`}
                                            >
                                                <UserRound size={14} /> {u.username}
                                            </a>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </>
                    );
                })()}
            </div>
        </main>
    );
}

function ListenerCard(props: { user: PublicListening["users"][number] }) {
    const u = props.user;
    return (
        <a
            class="listener-card"
            href={`/u/${encodeURIComponent(u.username)}`}
        >
            <CoverArt
                src={u.cover_url || fallbackCover(u.username, "artist")}
                name={u.username}
                kind="artist"
                size={120}
            />
            <span class="sand-text">{u.username}</span>
            <span class="sand-text dim">{u.track ? `${u.track.title} — ${u.track.artist || "?"}` : "Idle"}</span>
            {u.track && (
                <span class="sand-text dim listener-position">{fmtPosition(u.position, u.track.duration)}</span>
            )}
        </a>
    );
}

export function ProfilePage(props: RoutePropsForPath<"/u/:username">) {
    const [data, setData] = useState<PublicNow | null>(null);
    const [error, setError] = useState<string | null>(null);
    const username = decodeURIComponent(props.username || "");

    useEffect(() => {
        let cancelled = false;
        setData(null);
        API.publicNow(username)
            .then(d => { if (!cancelled) { setData(d); setError(null); } })
            .catch(e => { if (!cancelled) setError(String(e)); });
        return () => { cancelled = true; };
    }, [username]);

    return (
        <main class="content-profile profile-page">
            <div class="container">
                <div class="container profile-head">
                    <UserPfp username={username} size={64} />
                    <div class="container">
                        <h2>{username}</h2>
                        <span class="sand-text dim">Public listening profile</span>
                    </div>
                </div>
                {error && <span class="sand-text error">{error}</span>}
                {data == null
                    ? (error == null && <span class="sand-text dim">Loading profile…</span>)
                    : data.listening && data.track ? (
                        <div class="container profile-now">
                            <CoverArt
                                src={API.getTrackCoverUrl(String((data.track as any).id ?? (data.track as any).uuid ?? ""))}
                                name={String((data.track as any).title ?? username)}
                                kind="track"
                                size={140}
                            />
                            <div class="container">
                                <h3>Listening now</h3>
                                <span class="sand-text">{String((data.track as any).title ?? "")}</span>
                                <span class="sand-text dim">{String((data.track as any).artist ?? "")}</span>
                                <span class="sand-text dim">{fmtPosition(data.position, Number((data.track as any).duration) || 0)}</span>
                                <a class="button sand-btn sand-btn--secondary" href="/listeners">See everyone listening</a>
                            </div>
                        </div>
                    ) : (
                        <span class="sand-text dim">{`${username} isn't listening right now.`}</span>
                    )}
            </div>
        </main>
    );
}
