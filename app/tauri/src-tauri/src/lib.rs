mod shell;
mod youtube;

use tauri::{Emitter, Manager, WindowEvent};
use tauri_plugin_deep_link::DeepLinkExt;

#[cfg(desktop)]
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

fn close_to_tray(window: &tauri::WebviewWindow) {
    let app = window.app_handle().clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.hide();
                api.prevent_close();
            }
        }
    });
}

/// Registers global media keys on desktop and forwards presses to the web
/// player over a Tauri event. `core:default` already grants `listen` to the
/// hosted and bundled clients.
#[cfg(desktop)]
fn register_media_keys(app: &tauri::AppHandle) {
    use tauri_plugin_global_shortcut::ShortcutEvent;

    let bindings: [(&str, Code); 4] = [
        ("play-pause", Code::MediaPlayPause),
        ("next", Code::MediaTrackNext),
        ("prev", Code::MediaTrackPrevious),
        ("stop", Code::MediaStop),
    ];
    for (action, code) in bindings {
        let action = action.to_string();
        let shortcut = Shortcut::new(Some(Modifiers::empty()), code);
        let handle = app.clone();
        let payload = action.clone();
        if let Err(e) = app.global_shortcut().on_shortcut(
            shortcut,
            move |_app, _shortcut, event: ShortcutEvent| {
                if event.state == ShortcutState::Pressed {
                    if let Some(window) = handle.get_webview_window("main") {
                        let _ = window.emit("glassmusic:media-key", &payload);
                    }
                }
            },
        ) {
            eprintln!("could not register media key {action}: {e}");
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // Single instance must be registered before deep-link so second launches
    // deliver their glassmusic://oauth URL to the running app.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
            // Tauri matches configured schemes before handing argv to us, but
            // still validate before treating an argument as a deep link.
            for arg in argv.iter().skip(1) {
                let _ = shell::open_deeplink(app, arg);
            }
        }));
    }

    builder = builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_updater::Builder::new().build());

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_global_shortcut::Builder::new().build());
    }

    builder
        .manage(shell::ShellState::default())
        .invoke_handler(tauri::generate_handler![
            youtube::youtube_signin_open,
            youtube::youtube_signin_collect,
            youtube::youtube_signin_close,
            shell::register_server_origin,
            shell::app_platform,
            shell::set_background_playback,
        ])
        .setup(|app| {
            let handle = app.handle().clone();

            // Handle glassmusic://oauth when the app is launched by a link and
            // while it is already running.
            let open_handle = handle.clone();
            app.deep_link().on_open_url(move |event| {
                for url in event.urls() {
                    let _ = shell::open_deeplink(&open_handle, url.as_str());
                }
            });
            if let Some(initial) = app.deep_link().get_current().ok().flatten() {
                for url in initial {
                    let _ = shell::open_deeplink(&handle, url.as_str());
                }
            }
            // Installed desktop bundles register their scheme with the OS;
            // register at runtime on Linux/Windows so dev and AppImage work too.
            #[cfg(any(target_os = "linux", all(debug_assertions, windows)))]
            if let Err(e) = app.deep_link().register_all() {
                eprintln!("could not register deep link scheme: {e}");
            }

            #[cfg(desktop)]
            {
                if let Some(window) = app.get_webview_window("main") {
                    close_to_tray(&window);
                }
                let _ = shell::setup_tray(app);
                register_media_keys(app.handle());
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running glassmusic");
}
