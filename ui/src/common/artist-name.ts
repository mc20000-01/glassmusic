/** Display-side artist name cleanup.
 *
 * Older libraries (and servers before the v3 re-index) can store a credit with
 * a profile link attached, e.g. "@juniya (https://twitter.com/juniya_vt)".
 * The link and the leading handle are not part of the artist's name, so the
 * same person must not appear as several artists with different URLs.
 */

const URL_PARENS = /\s*\([^()]*(?:https?:\/\/|www\.|\.[a-z]{2,}\/)[^()]*\)/gi;
const HANDLE_PARENS = /\s*\([^()]*@[^()]*\)/g;
const BARE_URL = /https?:\/\/\S+|www\.\S+/gi;

export function cleanArtistName(name: string | null | undefined): string {
    let out = String(name ?? "");
    out = out.replace(URL_PARENS, "").replace(HANDLE_PARENS, "").replace(BARE_URL, "");
    out = out.replace(/\s+/g, " ").trim().replace(/^@+/, "").trim();
    return out || "Unknown Artist";
}

/** Case-insensitive identity key used to merge name variants on screen. */
export function artistNameKey(name: string | null | undefined): string {
    return cleanArtistName(name).toLocaleLowerCase();
}
