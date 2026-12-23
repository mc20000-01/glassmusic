import { signal, type Signal } from "@preact/signals";
import type { Option } from "flufi-ui/types";
import type { User } from "./net/types";
import { API, userFromJson } from "./net/api";

// glassmusic keeps the session in an HttpOnly cookie: the browser never holds a
// token, so "auth" here is just a flag that we know the server accepted us.
export type Auth = { type: "local"; token: "cookie" };

const auth: Signal<Option<Auth>> = signal(null);
const primaryServerAuth: Signal<Option<Auth>> = signal(null);

export const currentUser: Signal<Option<User>> = signal(null);
export const authCheckDone: Signal<boolean> = signal(false);
/** True when the server resolved a stored session to a different account. */
export const identityChanged: Signal<boolean> = signal(false);

// A browser cookie can be reissued by the server after an account change. Keep
// the last verified username outside the session so a reload cannot silently
// inherit someone else's identity (and their admin flag).
const SESSION_USER_KEY = "glassmusic:session-user:v1";

function rememberUser(user: User) {
    identityChanged.value = false;
    try { localStorage.setItem(SESSION_USER_KEY, user.username); } catch { /* private mode */ }
}

/** Returns false and clears the session when the username no longer matches. */
export function checkIdentity(user: User): boolean {
    let saved: string | null = null;
    try { saved = localStorage.getItem(SESSION_USER_KEY); } catch { /* private mode */ }
    if (saved && saved.toLowerCase() !== user.username.toLowerCase()) {
        identityChanged.value = true;
        void logout();
        return false;
    }
    rememberUser(user);
    return true;
}

export const getAuth = () => auth.value;
export const peekAuth = () => auth.peek();
export const getAuthSignal = () => auth;
export const setAuth = (tkn: Auth) => {
    auth.value = tkn;
    primaryServerAuth.value = tkn;
};
export const peekPrimaryServerAuth = () => primaryServerAuth.peek();

export async function login(username: string, password: string): Promise<User> {
    const data = await API.login(username.trim(), password);
    const user = userFromJson(data);
    rememberUser(user);
    currentUser.value = user;
    setAuth({ type: "local", token: "cookie" });
    return user;
}

export async function register(data: {
    username: string; password: string; invite?: string; email?: string;
}): Promise<User> {
    const res = await API.register({ ...data, username: data.username.trim() });
    const user = userFromJson(res);
    rememberUser(user);
    currentUser.value = user;
    setAuth({ type: "local", token: "cookie" });
    return user;
}

export async function logout(): Promise<void> {
    try { await API.logout(); } catch { /* session is already gone */ }
    auth.value = null;
    primaryServerAuth.value = null;
    currentUser.value = null;
    try { localStorage.removeItem(SESSION_USER_KEY); } catch { /* private mode */ }
}

async function load() {
    try {
        const me = await API.me();
        const user = userFromJson(me);
        if (!checkIdentity(user)) {
            authCheckDone.value = true;
            return;
        }
        currentUser.value = user;
        setAuth({ type: "local", token: "cookie" });
    } catch {
        auth.value = null;
    }
    authCheckDone.value = true;
}

load();
