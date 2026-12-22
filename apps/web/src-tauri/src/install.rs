//! Settings › Command line: put a `boardpond` command on the user's PATH.
//!  - macOS:   /usr/local/bin/boardpond (asks for an admin password if needed), like VS Code's `code`
//!  - Linux:   ~/.local/bin/boardpond
//!  - Windows: adds the app's folder to the user PATH (Boardpond.exe answers to `boardpond`)

use serde::Serialize;
use std::path::{Path, PathBuf};

const MARKER: &str = "Installed by Boardpond";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CliStatus {
    installed: bool,
    /// Where the `boardpond` command is (or would be) installed.
    path: String,
    /// The app executable that answers commands (always usable by its full path).
    exe: String,
    /// What to type: `boardpond` once installed, else the full path.
    command: String,
    note: Option<String>,
}

fn exe() -> Result<PathBuf, String> {
    // An AppImage runs from a temporary mount; $APPIMAGE is the file that stays.
    if let Ok(p) = std::env::var("APPIMAGE") {
        return Ok(PathBuf::from(p));
    }
    let p = std::env::current_exe().map_err(|e| e.to_string())?;
    Ok(p.canonicalize().unwrap_or(p))
}

/// The bundled helper script on macOS (Contents/Resources/boardpond), else the executable itself.
fn command_target() -> Result<PathBuf, String> {
    let exe = exe()?;
    #[cfg(target_os = "macos")]
    if let Some(helper) = exe.parent().and_then(|d| d.parent()).map(|c| c.join("Resources/boardpond")) {
        if helper.exists() {
            return Ok(helper);
        }
    }
    Ok(exe)
}

fn quote_sh(p: &Path) -> String {
    format!("'{}'", p.display().to_string().replace('\'', r"'\''"))
}

#[cfg(unix)]
fn target_path() -> PathBuf {
    if cfg!(target_os = "macos") {
        PathBuf::from("/usr/local/bin/boardpond")
    } else {
        PathBuf::from(std::env::var("HOME").unwrap_or_default()).join(".local/bin/boardpond")
    }
}

#[cfg(unix)]
fn is_ours(path: &Path) -> bool {
    std::fs::read_to_string(path).map(|s| s.contains(MARKER)).unwrap_or(false)
}

#[cfg(unix)]
fn status_inner() -> Result<CliStatus, String> {
    let path = target_path();
    let installed = is_ours(&path);
    let target = command_target()?;
    let mut note = None;
    if path.exists() && !installed {
        note = Some(format!("{} already exists and wasn't made by Boardpond.", path.display()));
    } else if cfg!(target_os = "linux") {
        let dir = path.parent().unwrap().to_path_buf();
        let on_path = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).any(|d| d == dir)).unwrap_or(false);
        if !on_path {
            note = Some("Add ~/.local/bin to your PATH to run it from any terminal.".into());
        }
    }
    Ok(CliStatus {
        installed,
        path: path.display().to_string(),
        exe: target.display().to_string(),
        command: if installed { "boardpond".into() } else { target.display().to_string() },
        note,
    })
}

#[cfg(unix)]
fn install_inner() -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    let path = target_path();
    if path.exists() && !is_ours(&path) {
        return Err(format!("{} already exists and wasn't made by Boardpond. Remove it first.", path.display()));
    }
    let script = format!("#!/bin/sh\n# {MARKER}: runs the app's command line.\nexec {} \"$@\"\n", quote_sh(&command_target()?));
    let direct = (|| -> std::io::Result<()> {
        std::fs::create_dir_all(path.parent().unwrap())?;
        std::fs::write(&path, &script)?;
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755))
    })();
    match direct {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::PermissionDenied && cfg!(target_os = "macos") => {
            let tmp = std::env::temp_dir().join("boardpond-command");
            std::fs::write(&tmp, &script).map_err(|e| e.to_string())?;
            let dir = path.parent().unwrap();
            as_admin(&format!(
                "mkdir -p {d} && cp {t} {p} && chmod 755 {p}",
                d = quote_sh(dir),
                t = quote_sh(&tmp),
                p = quote_sh(&path)
            ))
        }
        Err(e) => Err(format!("{}: {e}", path.display())),
    }
}

#[cfg(unix)]
fn uninstall_inner() -> Result<(), String> {
    let path = target_path();
    if !is_ours(&path) {
        return Ok(());
    }
    match std::fs::remove_file(&path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::PermissionDenied && cfg!(target_os = "macos") => as_admin(&format!("rm -f {}", quote_sh(&path))),
        Err(e) => Err(e.to_string()),
    }
}

/// macOS password prompt for writing to /usr/local/bin.
#[cfg(unix)]
fn as_admin(shell: &str) -> Result<(), String> {
    let apple = format!(
        "do shell script \"{}\" with prompt \"Boardpond wants to install the boardpond command.\" with administrator privileges",
        shell.replace('\\', "\\\\").replace('"', "\\\"")
    );
    let out = std::process::Command::new("/usr/bin/osascript").arg("-e").arg(apple).output().map_err(|e| e.to_string())?;
    if out.status.success() {
        Ok(())
    } else {
        let msg = String::from_utf8_lossy(&out.stderr).to_string();
        Err(if msg.contains("-128") { "Cancelled".into() } else { msg.trim().to_string() })
    }
}

// ---------------------------------------------------------------- Windows

#[cfg(windows)]
fn powershell(script: &str) -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    let out = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
        .output()
        .map_err(|e| e.to_string())?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

#[cfg(windows)]
fn app_dir() -> Result<String, String> {
    Ok(exe()?.parent().ok_or("no folder")?.display().to_string().trim_start_matches(r"\\?\").to_string())
}

#[cfg(windows)]
fn user_path_has(dir: &str) -> Result<bool, String> {
    let p = powershell("[Environment]::GetEnvironmentVariable('Path','User')")?;
    Ok(p.split(';').any(|d| d.trim_end_matches('\\').eq_ignore_ascii_case(dir.trim_end_matches('\\'))))
}

#[cfg(windows)]
fn status_inner() -> Result<CliStatus, String> {
    let dir = app_dir()?;
    let installed = user_path_has(&dir)?;
    let exe = exe()?.display().to_string().trim_start_matches(r"\\?\").to_string();
    Ok(CliStatus {
        installed,
        path: dir,
        command: if installed { "boardpond".into() } else { exe.clone() },
        exe,
        note: installed.then(|| "Open a new terminal window to use it.".to_string()),
    })
}

#[cfg(windows)]
fn install_inner() -> Result<(), String> {
    let dir = app_dir()?;
    if user_path_has(&dir)? {
        return Ok(());
    }
    let d = dir.replace('\'', "''");
    powershell(&format!(
        "$p=[Environment]::GetEnvironmentVariable('Path','User'); if ($p) {{ $p=$p.TrimEnd(';') + ';' }}; [Environment]::SetEnvironmentVariable('Path', $p + '{d}', 'User')"
    ))
    .map(|_| ())
}

#[cfg(windows)]
fn uninstall_inner() -> Result<(), String> {
    let d = app_dir()?.replace('\'', "''");
    powershell(&format!(
        "$p=[Environment]::GetEnvironmentVariable('Path','User'); $n=($p -split ';' | Where-Object {{ $_ -and ($_.TrimEnd('\\') -ne '{d}'.TrimEnd('\\')) }}) -join ';'; [Environment]::SetEnvironmentVariable('Path', $n, 'User')"
    ))
    .map(|_| ())
}

// ---------------------------------------------------------------- commands

#[tauri::command]
pub fn cli_status() -> Result<CliStatus, String> {
    status_inner()
}

#[tauri::command]
pub fn cli_install() -> Result<CliStatus, String> {
    install_inner()?;
    status_inner()
}

#[tauri::command]
pub fn cli_uninstall() -> Result<CliStatus, String> {
    uninstall_inner()?;
    status_inner()
}
