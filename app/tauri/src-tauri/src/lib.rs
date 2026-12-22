mod youtube;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            youtube::youtube_signin_open,
            youtube::youtube_signin_collect,
            youtube::youtube_signin_close,
        ])
        .run(tauri::generate_context!())
        .expect("error while running glassmusic");
}
