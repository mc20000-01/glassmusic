//! Admin-only YouTube Music sign-in helper.
//!
//! The desktop shell opens a dedicated incognito webview window on
//! music.youtube.com. Once the admin signs in, `youtube_signin_collect` reads
//! the YouTube/Google cookies from that isolated cookie store and returns a
//! Netscape cookies.txt string. The web UI uploads that text to
//! `POST /api/admin/youtube/cookies`; Rust never logs cookie values or sends
//! them anywhere else. `youtube_signin_close` clears the isolated browsing data
//! and closes the window.

use std::collections::BTreeMap;

use tauri::webview::Cookie;
use tauri::AppHandle;
#[cfg(desktop)]
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

pub const SIGN_IN_LABEL: &str = "youtube-signin";
pub const SIGN_IN_URL: &str = "https://music.youtube.com/";
/// 2100-01-01; Netscape rows need an expiry even for session cookies.
pub const EXPIRY: i64 = 4_102_444_800;
#[cfg(desktop)]
const DESKTOP_USER_AGENT: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 \
     (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const AUTH_NAMES: &[&str] = &[
    "SID",
    "SSID",
    "HSID",
    "APISID",
    "SAPISID",
    "LOGIN_INFO",
    "__Secure-1PSID",
    "__Secure-3PSID",
    "__Secure-1PAPISID",
    "__Secure-3PAPISID",
];

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Entry {
    pub domain: String,
    pub name: String,
    pub value: String,
    pub path: String,
    pub secure: bool,
    pub http_only: bool,
    pub expiry: i64,
}

/// Keeps only YouTube/Google hosts. Bare `youtube.com`/`google.com` get a
/// leading dot back because the underlying cookie crate strips it when reading
/// cookies from the webview.
pub fn normalize_domain(raw: &str) -> Option<String> {
    let domain = raw.trim().trim_start_matches('.').to_ascii_lowercase();
    if domain.is_empty()
        || domain
            .bytes()
            .any(|b| matches!(b, b'\t' | b'\r' | b'\n' | b' '))
    {
        return None;
    }
    if domain == "youtube.com" {
        return Some(".youtube.com".to_string());
    }
    if domain.ends_with(".youtube.com") {
        return Some(domain);
    }
    if domain == "google.com" {
        return Some(".google.com".to_string());
    }
    if domain.ends_with(".google.com") {
        return Some(domain);
    }
    None
}

fn valid_name(value: &str) -> bool {
    !value.is_empty()
        && !value.bytes().any(|b| {
            matches!(
                b,
                b'=' | b';' | b' ' | b'\t' | b'\r' | b'\n'
            )
        })
}

fn valid_value(value: &str) -> bool {
    !value.bytes().any(|b| matches!(b, b'\t' | b'\r' | b'\n' | 0))
}

fn valid_path(value: &str) -> bool {
    value.starts_with('/') && !value.bytes().any(|b| matches!(b, b'\t' | b'\r' | b'\n' | b' '))
}

fn entry_from_cookie(cookie: &Cookie<'_>) -> Option<Entry> {
    let domain = normalize_domain(cookie.domain()?)?;
    let name = cookie.name();
    let value = cookie.value();
    if !valid_name(name) || !valid_value(value) || value.is_empty() {
        return None;
    }
    let path = cookie
        .path()
        .filter(|p| valid_path(p))
        .unwrap_or("/")
        .to_string();
    let expiry = cookie
        .expires_datetime()
        .map(|dt| dt.unix_timestamp())
        .filter(|t| *t > 0)
        .unwrap_or(EXPIRY);
    Some(Entry {
        domain,
        name: name.to_string(),
        value: value.to_string(),
        path,
        secure: cookie.secure().unwrap_or(true),
        http_only: cookie.http_only().unwrap_or(false),
        expiry,
    })
}

pub fn entries_from_cookies(cookies: Vec<Cookie<'static>>) -> Vec<Entry> {
    normalize(cookies.iter().filter_map(entry_from_cookie))
}

/// Deduplicates by domain/path/name (last wins) and sorts deterministically.
pub fn normalize<I: IntoIterator<Item = Entry>>(entries: I) -> Vec<Entry> {
    let mut unique: BTreeMap<(String, String, String), Entry> = BTreeMap::new();
    for raw in entries {
        let Some(domain) = normalize_domain(&raw.domain) else {
            continue;
        };
        let path = if valid_path(&raw.path) {
            raw.path.clone()
        } else {
            "/".to_string()
        };
        if !valid_name(&raw.name) || !valid_value(&raw.value) || raw.value.is_empty() {
            continue;
        }
        let entry = Entry {
            domain,
            path,
            ..raw
        };
        unique.insert(
            (entry.domain.clone(), entry.name.clone(), entry.path.clone()),
            entry,
        );
    }
    unique.into_values().collect()
}

/// True when the captured session includes a YouTube/Google sign-in cookie.
pub fn has_session(entries: &[Entry]) -> bool {
    entries
        .iter()
        .any(|entry| AUTH_NAMES.contains(&entry.name.as_str()) && !entry.value.is_empty())
}

/// Renders Netscape cookies.txt text; returns an empty string when there is
/// nothing usable.
pub fn render(entries: &[Entry]) -> String {
    let rows = normalize(entries.iter().cloned());
    if rows.is_empty() {
        return String::new();
    }
    let mut out = String::from("# Netscape HTTP Cookie File\n");
    for entry in rows {
        let prefix = if entry.http_only { "#HttpOnly_" } else { "" };
        let subdomains = if entry.domain.starts_with('.') {
            "TRUE"
        } else {
            "FALSE"
        };
        let secure = if entry.secure { "TRUE" } else { "FALSE" };
        out.push_str(&format!(
            "{prefix}{}\t{subdomains}\t{}\t{secure}\t{}\t{}\t{}\n",
            entry.domain, entry.path, entry.expiry, entry.name, entry.value
        ));
    }
    out
}

#[cfg(desktop)]
fn require_window(app: &AppHandle) -> Result<tauri::WebviewWindow, String> {
    app.get_webview_window(SIGN_IN_LABEL)
        .ok_or_else(|| "The YouTube Music sign-in window is not open. Open it again to sign in.".to_string())
}

#[cfg(mobile)]
const MOBILE_SIGN_IN_UNSUPPORTED: &str =
    "The built-in YouTube Music sign-in window is available on desktop. Paste cookies.txt in Settings instead.";

/// Opens the YouTube Music sign-in window if it is not already open.
#[cfg(desktop)]
#[tauri::command]
pub async fn youtube_signin_open(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(SIGN_IN_LABEL) {
        let _ = window.show();
        let _ = window.set_focus();
        return Ok(());
    }
    let url = SIGN_IN_URL
        .parse()
        .map_err(|_| "could not build the YouTube Music address".to_string())?;
    WebviewWindowBuilder::new(&app, SIGN_IN_LABEL, WebviewUrl::External(url))
        .title("Sign in to YouTube Music")
        .inner_size(1024.0, 760.0)
        .center()
        .incognito(true)
        .user_agent(DESKTOP_USER_AGENT)
        .build()
        .map_err(|e| format!("could not open the YouTube Music window: {e}"))?;
    Ok(())
}

/// Reads the isolated sign-in session cookies and returns Netscape cookies.txt
/// text. The UI uploads it straight to the server; values are never logged.
#[cfg(desktop)]
#[tauri::command]
pub async fn youtube_signin_collect(app: AppHandle) -> Result<String, String> {
    let window = require_window(&app)?;
    let cookies = tauri::async_runtime::spawn_blocking(move || window.cookies())
        .await
        .map_err(|e| format!("could not read cookies: {e}"))?
        .map_err(|e| format!("could not read cookies: {e}"))?;
    let entries = entries_from_cookies(cookies);
    if !has_session(&entries) {
        return Err("Sign in to YouTube Music first, then tap Save cookies.".to_string());
    }
    let text = render(&entries);
    if text.is_empty() {
        return Err("Sign in to YouTube Music first, then tap Save cookies.".to_string());
    }
    Ok(text)
}

/// Clears the isolated sign-in browsing data and closes the window.
#[cfg(desktop)]
#[tauri::command]
pub async fn youtube_signin_close(app: AppHandle) -> Result<(), String> {
    let Some(window) = app.get_webview_window(SIGN_IN_LABEL) else {
        return Ok(());
    };
    let cleared = tauri::async_runtime::spawn_blocking(move || {
        let _ = window.clear_all_browsing_data();
        let _ = window.close();
    })
    .await;
    cleared.map_err(|e| format!("could not close the sign-in window: {e}"))
}

// Mobile webviews are single-window; the paste cookies.txt fallback stays.
#[cfg(mobile)]
#[tauri::command]
pub async fn youtube_signin_open(_app: AppHandle) -> Result<(), String> {
    Err(MOBILE_SIGN_IN_UNSUPPORTED.to_string())
}

#[cfg(mobile)]
#[tauri::command]
pub async fn youtube_signin_collect(_app: AppHandle) -> Result<String, String> {
    Err(MOBILE_SIGN_IN_UNSUPPORTED.to_string())
}

#[cfg(mobile)]
#[tauri::command]
pub async fn youtube_signin_close(_app: AppHandle) -> Result<(), String> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(domain: &str, name: &str, value: &str) -> Entry {
        Entry {
            domain: domain.to_string(),
            name: name.to_string(),
            value: value.to_string(),
            path: "/".to_string(),
            secure: true,
            http_only: false,
            expiry: EXPIRY,
        }
    }

    #[test]
    fn netscape_file_keeps_only_youtube_and_google_cookies() {
        let entries = vec![
            entry(".youtube.com", "SAPISID", "abc=def"),
            Entry {
                http_only: true,
                ..entry("accounts.google.com", "__Secure-1PSID", "session")
            },
            entry("example.com", "SID", "nope"),
        ];

        let rows = normalize(entries);
        assert_eq!(
            rows.iter().map(|e| e.name.as_str()).collect::<Vec<_>>(),
            vec!["SAPISID", "__Secure-1PSID"]
        );
        assert!(has_session(&rows));

        let text = render(&rows);
        assert!(text.starts_with("# Netscape HTTP Cookie File\n"));
        assert!(text.contains(".youtube.com\tTRUE\t/\tTRUE\t4102444800\tSAPISID\tabc=def\n"));
        assert!(text.contains(
            "#HttpOnly_accounts.google.com\tFALSE\t/\tTRUE\t4102444800\t__Secure-1PSID\tsession\n"
        ));
        assert!(!text.contains("example.com"));
    }

    #[test]
    fn duplicates_are_deduped_and_sorted_deterministically() {
        let entries = vec![
            entry(".youtube.com", "SAPISID", "sapi"),
            entry(".youtube.com", "LOGIN_INFO", "new"),
            entry("youtube.com", "LOGIN_INFO", "old"),
            entry(".google.com", "SSID", "ssid"),
        ];

        let rows = normalize(entries);
        assert_eq!(
            rows.iter().map(|e| e.name.as_str()).collect::<Vec<_>>(),
            vec!["SSID", "LOGIN_INFO", "SAPISID"]
        );
        let login = rows.iter().find(|e| e.name == "LOGIN_INFO").unwrap();
        assert_eq!(login.value, "old");
        assert_eq!(login.domain, ".youtube.com");
    }

    #[test]
    fn malformed_and_foreign_cookies_are_dropped() {
        assert!(normalize(vec![entry(".youtube.com", "bad\nname", "x")]).is_empty());
        assert!(normalize(vec![entry(".youtube.com", "SID", "has\ttab")]).is_empty());
        assert!(normalize(vec![entry(".youtube.com", "SID", "")]).is_empty());
        assert!(normalize(vec![entry("example.com", "SID", "x")]).is_empty());
        assert_eq!(render(&[]), "");
    }

    #[test]
    fn sign_in_detection_recognises_legacy_and_secure_names() {
        assert!(has_session(&[entry(".youtube.com", "SID", "x")]));
        assert!(has_session(&[entry(".google.com", "__Secure-3PSID", "x")]));
        assert!(has_session(&[entry(".youtube.com", "LOGIN_INFO", "x")]));
        assert!(!has_session(&[entry(
            ".youtube.com",
            "VISITOR_INFO1_LIVE",
            "x"
        )]));
        assert!(!has_session(&[entry(".youtube.com", "SID", "")]));
    }

    #[test]
    fn session_cookies_get_a_future_expiry_for_the_downloader() {
        let cookie = Cookie::parse("SAPISID=value; Domain=.youtube.com; Path=/; Secure").unwrap();
        let entries = entries_from_cookies(vec![cookie.into_owned()]);
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].domain, ".youtube.com");
        assert_eq!(entries[0].expiry, EXPIRY);
        assert!(render(&entries).contains("\t4102444800\tSAPISID\tvalue\n"));
    }

    #[test]
    fn cookie_domain_dot_is_restored_for_bare_domains() {
        // The cookie crate strips the leading dot when reading the webview store.
        let cookie = Cookie::parse("SID=value; Domain=youtube.com; Path=/; Secure").unwrap();
        let entries = entries_from_cookies(vec![cookie.into_owned()]);
        assert_eq!(entries[0].domain, ".youtube.com");

        let google = Cookie::parse("SID=value; Domain=google.com; Path=/; Secure").unwrap();
        assert_eq!(entries_from_cookies(vec![google.into_owned()])[0].domain, ".google.com");
    }

    #[test]
    fn remote_capability_matches_https_hosted_and_custom_servers() {
        use tauri::utils::url::UrlPattern;

        let raw = include_str!("../capabilities/remote-web.json");
        let capability: serde_json::Value = serde_json::from_str(raw).unwrap();
        let patterns: Vec<UrlPattern> = capability["remote"]["urls"]
            .as_array()
            .unwrap()
            .iter()
            .map(|url| url.as_str().unwrap().parse().unwrap())
            .collect();

        let matches = |candidate: &str| {
            let url: tauri::Url = candidate.parse().unwrap();
            patterns.iter().any(|pattern| pattern.test(&url))
        };
        assert!(matches("https://glassmusic.sdisk.us/settings"));
        assert!(matches("https://music.example.org/settings"));
        assert!(matches("https://music.example.org:8443/settings"));
        assert!(matches("http://192.168.1.20:5000/"));
        assert!(!matches("file:///etc/passwd"));
        assert!(!matches("tauri://localhost/"));
    }
}
