pub mod cli;
mod install;
mod migrate;
mod plugins;

use tauri::Manager;

/// The app's side of the data-file lock shared with the CLI (see `cli::lock_file`).
#[tauri::command]
fn data_lock(app: tauri::AppHandle, name: String) -> bool {
    match app.path().app_data_dir() {
        Ok(dir) => cli::lock_file(&dir.join(name).to_string_lossy(), 3000),
        Err(_) => false,
    }
}

#[tauri::command]
fn data_unlock(app: tauri::AppHandle, name: String) {
    if let Ok(dir) = app.path().app_data_dir() {
        cli::unlock_file(&dir.join(name).to_string_lossy());
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|_app| {
            // Data from before the rename (ProjectBoard → Boardpond), before the page reads anything.
            if let Ok(dir) = _app.path().app_data_dir() {
                migrate::from_projectboard(&dir);
            }
            // Windows / Linux: the app draws its own title bar with window buttons
            // (macOS keeps the native ones, overlaid on the sidebar).
            #[cfg(not(target_os = "macos"))]
            if let Some(w) = _app.get_webview_window("main") {
                let _ = w.set_decorations(false);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            install::cli_status,
            install::cli_install,
            install::cli_uninstall,
            plugins::plugin_read_folder,
            plugins::open_external,
            plugins::oauth_listen,
            plugins::oauth_wait,
            plugins::oauth_cancel,
            data_lock,
            data_unlock,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Boardpond");
}
