//! Desktop/mobile shell integration: trusted server origins, deep links and tray.
//!
//! The packaged app loads the hosted client so it shares cookies with the web
//! app. Only the hosted origin and localhost development origins may invoke the
//! admin YouTube sign-in commands by default. When the user configures another
//! server in Settings, `register_server_origin` validates its origin and grants
//! those commands to that exact origin at runtime.
//!
//! Deep links use `glassmusic://oauth?...`, the same hand-off URL as the native
//! Android/iOS apps. The Rust side turns the token into a same-origin server
//! URL so the hosted WebView gets a normal session cookie. No cookies, tokens
//! or passwords are ever logged.

use std::sync::Mutex;

use tauri::ipc::CapabilityBuilder;
use tauri::{AppHandle, Manager};

pub const DEFAULT_SERVER_ORIGIN: &str = "https://glassmusic.sdisk.us";
pub const DEEP_LINK_SCHEME: &str = "glassmusic";
pub const DEEP_LINK_HOST: &str = "oauth";
pub const TRAY_SHOW_ID: &str = "tray-show";
pub const TRAY_QUIT_ID: &str = "tray-quit";

#[derive(Default)]
pub struct ShellState {
    pub server_origin: Mutex<String>,
}

/// Current server origin, falling back to the hosted deployment.
pub fn server_origin(app: &AppHandle) -> String {
    app.try_state::<ShellState>()
        .and_then(|s| s.server_origin.lock().ok().map(|v| v.clone()))
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| DEFAULT_SERVER_ORIGIN.to_string())
}

/// Validates and normalizes a configured server into an http(s) origin.
/// Rejects credentials, query strings, fragments, wildcards and non-http(s) schemes.
pub fn valid_server_origin(input: &str) -> Option<String> {
    let url = tauri::Url::parse(input.trim()).ok()?;
    if !matches!(url.scheme(), "http" | "https") {
        return None;
    }
    if url.host_str().is_none() || !url.username().is_empty() || url.password().is_some() {
        return None;
    }
    if url.query().is_some() || url.fragment().is_some() {
        return None;
    }
    if !matches!(url.path(), "" | "/") {
        return None;
    }
    let host = url.host_str()?;
    if host.is_empty() || host.contains('*') {
        return None;
    }
    let origin = url.origin().ascii_serialization();
    if origin == "null" || !origin.starts_with("http") {
        return None;
    }
    Some(origin)
}

/// Local development origins are covered by the static remote capability.
pub fn is_local_origin(origin: &str) -> bool {
    let Ok(url) = tauri::Url::parse(origin) else {
        return false;
    };
    let host = url.host_str().unwrap_or("");
    matches!(host, "localhost" | "127.0.0.1" | "[::1]" | "10.0.2.2")
}

/// Relative remote URL pattern that authorizes every path on one origin.
pub fn capability_url_pattern(origin: &str) -> String {
    format!("{}/*", origin.trim_end_matches('/'))
}

/// Stable permission identifier for one custom origin (ascii alnum and dashes).
pub fn custom_capability_id(origin: &str) -> String {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in origin.bytes() {
        hash ^= u64::from(byte);
        hash = hash.wrapping_mul(0x100_0000_01b3);
    }
    format!("custom-server-{hash:016x}")
}

/// Authorizes the three admin sign-in commands and updater for one custom origin.
fn grant_custom_origin(app: &AppHandle, origin: &str) -> Result<(), String> {
    let capability = CapabilityBuilder::new(custom_capability_id(origin))
        .local(false)
        .window("main")
        .remote(capability_url_pattern(origin))
        .permission("allow-youtube-signin")
        .permission("updater:default")
        .permission("core:event:default");
    app.add_capability(capability)
        .map_err(|e| format!("could not authorize custom server: {e}"))
}

/// Registers the server URL from Settings so packaged/custom servers get the
/// same capabilities as the hosted shell without widening static permissions.
#[tauri::command]
pub fn register_server_origin(app: AppHandle, url: String) -> Result<String, String> {
    let origin = valid_server_origin(&url).ok_or_else(|| {
        "Server URL must be a plain http(s) address without credentials or query.".to_string()
    })?;
    if origin != DEFAULT_SERVER_ORIGIN && !is_local_origin(&origin) {
        grant_custom_origin(&app, &origin)?;
    }
    if let Some(state) = app.try_state::<ShellState>() {
        if let Ok(mut current) = state.server_origin.lock() {
            *current = origin.clone();
        }
    }
    Ok(origin)
}

/// Lets the web UI hide desktop-only controls (admin sign-in window, tray,
/// updater) on Android and iOS.
#[tauri::command]
pub fn app_platform() -> &'static str {
    if cfg!(mobile) { "mobile" } else { "desktop" }
}

/// Starts/stops the Android foreground media-playback service and prevents the
/// WebView from suspending audio while music plays in the background. No-op on
/// desktop and iOS (which use Web Media Session / UIBackgroundModes).
#[tauri::command]
pub fn set_background_playback(active: bool) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        use tauri::tao::platform::android::prelude::{jni, main_android_context};
        let context = main_android_context()
            .ok_or_else(|| "Android activity is not available".to_string())?;
        let vm = unsafe { jni::JavaVM::from_raw(context.java_vm.cast()) }
            .map_err(|e| format!("could not access Java VM: {e}"))?;
        let mut env = vm.attach_current_thread()
            .map_err(|e| format!("could not attach JNI thread: {e}"))?;
        let activity = unsafe { jni::objects::JObject::from_raw(context.context_jobject.cast()) };
        env.call_static_method(
            "dev/glassmusic/app/MediaPlaybackBridge",
            "setPlaybackActive",
            "(Landroid/content/Context;Z)V",
            &[
                jni::objects::JValue::Object(&activity),
                jni::objects::JValue::Bool(i8::from(active) as jni::sys::jboolean),
            ],
        )
        .map_err(|e| format!("could not update Android playback service: {e}"))?;
    }
    let _ = active;
    Ok(())
}

fn safe_token(value: &str) -> Option<String> {
    let cleaned = value.trim();
    if cleaned.len() < 8
        || cleaned.len() > 256
        || !cleaned.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
    {
        return None;
    }
    Some(cleaned.to_string())
}

/// Parses a `glassmusic://oauth?...` deep link into a same-origin server path.
///
/// Only `?token=` (OAuth sign-in hand-off) and `?linked=` (account link) are
/// accepted; any other host or parameter is ignored so a deep link can never
/// become an open redirect.
pub fn deeplink_relative_target(raw: &str) -> Option<String> {
    let url = tauri::Url::parse(raw.trim()).ok()?;
    if url.scheme() != DEEP_LINK_SCHEME || url.host_str() != Some(DEEP_LINK_HOST) {
        return None;
    }
    let mut target = tauri::Url::parse(DEFAULT_SERVER_ORIGIN).ok()?;
    let mut has_param = false;
    for (key, value) in url.query_pairs() {
        match key.as_ref() {
            "token" => {
                if let Some(token) = safe_token(&value) {
                    target.set_path("/api/auth/deeplink");
                    target.query_pairs_mut().append_pair("token", &token);
                    has_param = true;
                }
            }
            "linked" => {
                let link = value.trim();
                if matches!(link, "discord" | "rotur") {
                    target.set_path("/settings");
                    target.query_pairs_mut().append_pair("linked", link);
                    has_param = true;
                }
            }
            _ => {}
        }
    }
    if !has_param {
        return None;
    }
    let mut path = target.path().to_string();
    if let Some(query) = target.query() {
        path.push('?');
        path.push_str(query);
    }
    Some(path)
}

/// Resolves a deep-link target against the configured server and focuses the app.
pub fn open_deeplink(app: &AppHandle, raw: &str) -> Option<String> {
    let relative = deeplink_relative_target(raw)?;
    let origin = server_origin(app);
    let mut url = tauri::Url::parse(&origin).ok()?;
    url.set_path(relative.split('?').next().unwrap_or("/"));
    if let Some(query) = relative.split_once('?').map(|(_, q)| q) {
        url.set_query(Some(query));
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
        let _ = window.navigate(url.clone());
    }
    Some(url.to_string())
}

/// Tray icon: show/hide the main window and quit explicitly.
#[cfg(desktop)]
pub fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem};
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};

    let show = MenuItem::with_id(app, TRAY_SHOW_ID, "Show glassmusic", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, TRAY_QUIT_ID, "Quit glassmusic", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &quit])?;

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .tooltip("glassmusic")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            TRAY_QUIT_ID => app.exit(0),
            _ => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
        });
    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }
    // A headless Linux CI build may not provide a system tray; don't fail the
    // app or its updater just because the tray cannot be registered.
    let _ = builder.build(app);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri::utils::url::UrlPattern;

    #[test]
    fn remote_capability_accepts_hosted_and_local_origins_only() {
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
        assert!(matches("http://localhost:5173/"));
        assert!(matches("http://127.0.0.1:5000/"));
        assert!(matches("http://10.0.2.2:5000/"));
        assert!(!matches("https://evil.example.org/"));
        assert!(!matches("http://192.168.1.20:5000/"));
        assert!(!matches("file:///etc/passwd"));
    }

    #[test]
    fn dynamic_capability_matches_only_the_configured_origin() {
        let origin = "https://music.example.org:8443";
        let pattern: UrlPattern = capability_url_pattern(origin).parse().unwrap();
        let url: tauri::Url = "https://music.example.org:8443/settings".parse().unwrap();
        assert!(pattern.test(&url));
        let root: tauri::Url = origin.parse().unwrap();
        assert!(pattern.test(&root));
        let foreign: tauri::Url = "https://music.example.org.evil.test/settings"
            .parse()
            .unwrap();
        assert!(!pattern.test(&foreign));
        assert!(custom_capability_id(origin).starts_with("custom-server-"));
    }

    #[test]
    fn server_origin_validation_rejects_unsafe_addresses() {
        assert_eq!(
            valid_server_origin("https://glassmusic.sdisk.us/").as_deref(),
            Some("https://glassmusic.sdisk.us")
        );
        assert_eq!(
            valid_server_origin("http://192.168.1.20:5000").as_deref(),
            Some("http://192.168.1.20:5000")
        );
        assert_eq!(valid_server_origin("ftp://example.org"), None);
        assert_eq!(valid_server_origin("https://user:pass@example.org"), None);
        assert_eq!(valid_server_origin("https://example.org?x=1"), None);
        assert_eq!(valid_server_origin("https://example.org/api"), None);
        assert_eq!(valid_server_origin("https://*.example.org"), None);
        assert!(is_local_origin("http://localhost:5173"));
        assert!(!is_local_origin("https://glassmusic.sdisk.us"));
    }

    #[test]
    fn oauth_deeplinks_only_accept_expected_host_and_parameters() {
        assert_eq!(
            deeplink_relative_target("glassmusic://oauth?token=abc123XY&username=me").as_deref(),
            Some("/api/auth/deeplink?token=abc123XY")
        );
        assert_eq!(
            deeplink_relative_target("glassmusic://oauth?linked=discord").as_deref(),
            Some("/settings?linked=discord")
        );
        assert_eq!(deeplink_relative_target("glassmusic://oauth"), None);
        assert_eq!(deeplink_relative_target("glassmusic://oauth?token=short"), None);
        assert_eq!(
            deeplink_relative_target("glassmusic://oauth?token=abc123XY&linked=evil"),
            Some("/api/auth/deeplink?token=abc123XY".to_string())
        );
        assert_eq!(deeplink_relative_target("glassmusic://evil/x?token=abc123XY"), None);
        assert_eq!(deeplink_relative_target("https://glassmusic.sdisk.us/"), None);
    }
}
