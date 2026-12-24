/** Sidebar layout used at desktop widths. Rebuilt on sandUI primitives. */
import {
    Download, Film, Heart, Home, ListMusic, MessageCircle, MonitorSmartphone, Radio, Search,
    Settings, ShieldCheck, Sparkles, Upload, UserRound
} from "lucide-preact";
import { currentUser } from "../../common/auth";
import { NavLink } from "./NavLink";

export function LeftSidebarDesktopOpenedContent() {
    return (
        <div class="opened">
            <div class="mini-header dim">Library</div>
            <NavLink href="/" icon={<Home size={16} />}>Home</NavLink>
            <NavLink href="/search" icon={<Search size={16} />}>Search</NavLink>
            <NavLink href="/likes" icon={<Heart size={16} />}>Liked songs</NavLink>
            <NavLink href="/artists" icon={<UserRound size={16} />}>Artists</NavLink>
            <NavLink href="/playlists" icon={<ListMusic size={16} />}>Playlists</NavLink>
            <NavLink href="/offline" icon={<Download size={16} />}>Downloads</NavLink>
            <NavLink href="/upload" icon={<Upload size={16} />}>Add music</NavLink>
            <NavLink href="/ideas" icon={<MessageCircle size={16} />}>Ideas</NavLink>
            <NavLink href="/rewind" icon={<Sparkles size={16} />}>Rewind</NavLink>
            <NavLink href="/following" icon={<Radio size={16} />}>Following</NavLink>
            <NavLink href="/videos" icon={<Film size={16} />}>Videos</NavLink>
            <div class="mini-header dim">Account</div>
            <NavLink href="/settings" icon={<Settings size={16} />}>Settings</NavLink>
            <NavLink href="/devices" icon={<MonitorSmartphone size={16} />}>Devices</NavLink>
            {currentUser.value?.is_admin && (
                <NavLink href="/admin" icon={<ShieldCheck size={16} />}>Admin</NavLink>
            )}
        </div>
    );
}

export function LeftSidebarDesktopClosedContent() {
    return (
        <div class="closed">
            <NavLink href="/" icon={<Home size={18} />}><span class="sr-only">Home</span></NavLink>
            <NavLink href="/search" icon={<Search size={18} />}><span class="sr-only">Search</span></NavLink>
            <NavLink href="/likes" icon={<Heart size={18} />}><span class="sr-only">Liked songs</span></NavLink>
            <NavLink href="/artists" icon={<UserRound size={18} />}><span class="sr-only">Artists</span></NavLink>
            <NavLink href="/playlists" icon={<ListMusic size={18} />}><span class="sr-only">Playlists</span></NavLink>
            <NavLink href="/offline" icon={<Download size={18} />}><span class="sr-only">Downloads</span></NavLink>
            <NavLink href="/ideas" icon={<MessageCircle size={18} />}><span class="sr-only">Ideas</span></NavLink>
            <NavLink href="/following" icon={<Radio size={18} />}><span class="sr-only">Following</span></NavLink>
            <NavLink href="/videos" icon={<Film size={18} />}><span class="sr-only">Videos</span></NavLink>
            <NavLink href="/settings" icon={<Settings size={18} />}><span class="sr-only">Settings</span></NavLink>
        </div>
    );
}
