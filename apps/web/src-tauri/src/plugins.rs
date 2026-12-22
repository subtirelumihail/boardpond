//! Host helpers for plugins: read a plugin folder, open the system browser,
//! and receive an OAuth redirect on a localhost port ("loopback" flow).
//! Standard library only: no extra crates.

use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

const MANIFEST_FILE: &str = "boardpond-plugin.json";

#[derive(Serialize)]
pub struct PluginFolder {
    /// Raw manifest JSON text.
    manifest: String,
    /// The plugin's bundled JavaScript (the file named by "main").
    code: String,
    /// Absolute path of the folder.
    path: String,
}

/// Read `boardpond-plugin.json` and its `main` file from a folder the user picked.
#[tauri::command]
pub fn plugin_read_folder(path: String) -> Result<PluginFolder, String> {
    let dir = PathBuf::from(&path).canonicalize().map_err(|e| format!("Folder not found: {e}"))?;
    // Plugins made before the rename to Boardpond have `projectboard-plugin.json`.
    let manifest_path = [MANIFEST_FILE, "projectboard-plugin.json"].iter().map(|f| dir.join(f)).find(|p| p.exists()).unwrap_or_else(|| dir.join(MANIFEST_FILE));
    let manifest = std::fs::read_to_string(&manifest_path)
        .map_err(|_| format!("No {MANIFEST_FILE} in {}", dir.display()))?;
    let json: serde_json::Value =
        serde_json::from_str(&manifest).map_err(|e| format!("{MANIFEST_FILE} is not valid JSON: {e}"))?;
    let main = json
        .get("main")
        .and_then(|m| m.as_str())
        .ok_or_else(|| format!("{MANIFEST_FILE} has no \"main\" entry"))?;
    let main_path = dir
        .join(main)
        .canonicalize()
        .map_err(|_| format!("\"main\" file {main} not found. Did you build the plugin?"))?;
    if !main_path.starts_with(&dir) {
        return Err("\"main\" must be inside the plugin folder".into());
    }
    let code = std::fs::read_to_string(&main_path).map_err(|e| format!("Could not read {main}: {e}"))?;
    Ok(PluginFolder { manifest, code, path: dir.display().to_string() })
}

/// Open an http(s) URL in the default browser.
#[tauri::command]
pub fn open_external(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://") || url.starts_with("mailto:")) {
        return Err("Only http(s) and mailto: links can be opened".into());
    }
    #[cfg(target_os = "macos")]
    let r = std::process::Command::new("open").arg(&url).spawn();
    #[cfg(target_os = "windows")]
    let r = std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", &url]).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let r = std::process::Command::new("xdg-open").arg(&url).spawn();
    r.map(|_| ()).map_err(|e| format!("Could not open the browser: {e}"))
}

fn listeners() -> &'static Mutex<HashMap<u16, TcpListener>> {
    static L: OnceLock<Mutex<HashMap<u16, TcpListener>>> = OnceLock::new();
    L.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Start listening on 127.0.0.1 with a random free port; returns the port.
#[tauri::command]
pub fn oauth_listen() -> Result<u16, String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    listeners().lock().unwrap().insert(port, listener);
    Ok(port)
}

/// Stop listening on a port opened by `oauth_listen`.
#[tauri::command]
pub fn oauth_cancel(port: u16) {
    listeners().lock().unwrap().remove(&port);
}

const DONE_PAGE: &str = "<!doctype html><meta charset=utf-8><title>Boardpond</title>\
<body style=\"font-family:system-ui;display:grid;place-items:center;height:90vh;color:#333\">\
<div style=\"text-align:center\"><h2>You're signed in</h2><p>You can close this tab and go back to Boardpond.</p></div>";

/// Wait for one browser request to the port, answer it with a "you can close this tab" page,
/// and return its path + query string (e.g. "/?code=…&state=…").
#[tauri::command]
pub async fn oauth_wait(port: u16, timeout_secs: Option<u64>) -> Result<String, String> {
    let timeout = Duration::from_secs(timeout_secs.unwrap_or(300));
    tauri::async_runtime::spawn_blocking(move || {
        let start = Instant::now();
        loop {
            let accepted = {
                let map = listeners().lock().unwrap();
                let Some(l) = map.get(&port) else { return Err("Sign-in was cancelled".to_string()) };
                l.accept()
            };
            match accepted {
                Ok((stream, _)) => {
                    if let Some(target) = handle(stream) {
                        listeners().lock().unwrap().remove(&port);
                        return Ok(target);
                    }
                }
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    if start.elapsed() > timeout {
                        listeners().lock().unwrap().remove(&port);
                        return Err("Timed out waiting for the browser".to_string());
                    }
                    std::thread::sleep(Duration::from_millis(100));
                }
                Err(e) => return Err(e.to_string()),
            }
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Answer one HTTP request. Returns the request target unless it was a stray request (favicon).
fn handle(mut stream: TcpStream) -> Option<String> {
    stream.set_nonblocking(false).ok()?;
    stream.set_read_timeout(Some(Duration::from_secs(5))).ok()?;
    let mut buf = [0u8; 8192];
    let n = stream.read(&mut buf).ok()?;
    let req = String::from_utf8_lossy(&buf[..n]);
    let target = req.lines().next()?.split_whitespace().nth(1)?.to_string();
    if target.starts_with("/favicon") {
        let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        return None;
    }
    let resp = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        DONE_PAGE.len(),
        DONE_PAGE
    );
    let _ = stream.write_all(resp.as_bytes());
    let _ = stream.flush();
    Some(target)
}
