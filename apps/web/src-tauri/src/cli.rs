//! Command-line mode: `Boardpond <args>` runs the CLI instead of opening a window.
//!
//! All the logic lives in TypeScript (packages/cli + packages/core, the same code the app uses).
//! Its bundle is compiled into this executable and run on QuickJS, a small embedded JavaScript
//! engine, so users need neither Node.js nor a separate download. This file only gives that
//! script access to files, stdin/stdout and environment variables.

use rquickjs::{CatchResultExt, Context, Function, Object, Runtime};
use std::io::{BufRead, Read, Write};
use std::sync::atomic::{AtomicI32, Ordering};
use std::sync::Arc;

/// Built by `pnpm --filter @boardpond/cli build` (runs before `tauri dev` / `tauri build`).
const SCRIPT: &str = include_str!("../cli/boardpond.js");

/// Should this launch run the CLI? Any real argument means yes.
/// (macOS adds `-psn_…` when an app is opened from Finder on old systems.)
pub fn args() -> Vec<String> {
    std::env::args().skip(1).filter(|a| !a.starts_with("-psn_")).collect()
}

fn platform() -> &'static str {
    match std::env::consts::OS {
        "macos" => "darwin",
        "windows" => "win32",
        other => other,
    }
}

fn write_atomic(path: &str, text: &str) -> std::io::Result<()> {
    let path = std::path::Path::new(path);
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    // A temp name per process, so two writers never share (and clobber) one temp file.
    let tmp = path.with_extension(format!("json.{}.tmp", std::process::id()));
    std::fs::write(&tmp, text)?;
    std::fs::rename(&tmp, path)
}

/// Cross-process lock next to the data file (`<file>.lock`, created exclusively).
/// The CLI, MCP calls and the app hold it only while they read-modify-write the file.
/// Waits up to `wait_ms`; a lock older than 10 s is treated as left behind by a crashed process.
pub fn lock_file(path: &str, wait_ms: u64) -> bool {
    use std::time::{Duration, Instant, SystemTime};
    let lock = format!("{path}.lock");
    if let Some(dir) = std::path::Path::new(path).parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let start = Instant::now();
    loop {
        match std::fs::OpenOptions::new().write(true).create_new(true).open(&lock) {
            Ok(mut f) => {
                let _ = write!(f, "{}", std::process::id());
                return true;
            }
            Err(_) => {
                let stale = std::fs::metadata(&lock)
                    .and_then(|m| m.modified())
                    .map(|t| SystemTime::now().duration_since(t).unwrap_or_default() > Duration::from_secs(10))
                    .unwrap_or(false);
                if stale {
                    let _ = std::fs::remove_file(&lock);
                    continue;
                }
                if start.elapsed() > Duration::from_millis(wait_ms) {
                    return false;
                }
                std::thread::sleep(Duration::from_millis(15));
            }
        }
    }
}

pub fn unlock_file(path: &str) {
    let _ = std::fs::remove_file(format!("{path}.lock"));
}

pub fn run(args: Vec<String>) -> i32 {
    attach_console();
    let rt = Runtime::new().expect("start JavaScript engine");
    let ctx = Context::full(&rt).expect("create JavaScript context");
    let exit = Arc::new(AtomicI32::new(-1));

    let started = ctx.with(|ctx| -> Result<(), String> {
        let setup = || -> rquickjs::Result<()> {
            let h = Object::new(ctx.clone())?;
            h.set("args", args)?;
            h.set("platform", platform())?;
            h.set("env", Function::new(ctx.clone(), |name: String| std::env::var(name).ok())?)?;
            h.set("readFile", Function::new(ctx.clone(), |p: String| std::fs::read_to_string(p).ok())?)?;
            // Returns null on success, or an error message (the script turns it into an exception).
            h.set(
                "writeFileAtomic",
                Function::new(ctx.clone(), |p: String, text: String| write_atomic(&p, &text).err().map(|e| e.to_string()))?,
            )?;
            h.set("lock", Function::new(ctx.clone(), |p: String| lock_file(&p, 5000))?)?;
            h.set("unlock", Function::new(ctx.clone(), |p: String| unlock_file(&p))?)?;
            h.set(
                "readStdin",
                Function::new(ctx.clone(), || {
                    let mut s = String::new();
                    let _ = std::io::stdin().read_to_string(&mut s);
                    s
                })?,
            )?;
            h.set(
                "readLine",
                Function::new(ctx.clone(), || {
                    let mut s = String::new();
                    match std::io::stdin().lock().read_line(&mut s) {
                        Ok(0) | Err(_) => None,
                        Ok(_) => Some(s.trim_end_matches(['\n', '\r']).to_string()),
                    }
                })?,
            )?;
            h.set(
                "out",
                Function::new(ctx.clone(), |t: String| {
                    let mut o = std::io::stdout().lock();
                    let _ = o.write_all(t.as_bytes());
                    let _ = o.flush();
                })?,
            )?;
            h.set(
                "err",
                Function::new(ctx.clone(), |t: String| {
                    let _ = std::io::stderr().write_all(t.as_bytes());
                })?,
            )?;
            let code = exit.clone();
            h.set("done", Function::new(ctx.clone(), move |c: i32| code.store(c, Ordering::SeqCst))?)?;
            ctx.globals().set("__pbHost", h)?;
            Ok(())
        };
        setup().map_err(|e| e.to_string())?;
        ctx.eval::<(), _>(SCRIPT).catch(&ctx).map_err(|e| e.to_string())?;
        // Run the script's promises (it's async-shaped, but nothing actually waits on I/O).
        loop {
            match ctx.drain_jobs() {
                Ok(()) => return Ok(()),
                Err(e) => {
                    let v = e.into_value(&ctx).map_err(|e| e.to_string())?;
                    eprintln!("error: {v:?}");
                }
            }
        }
    });
    if let Err(e) = started {
        eprintln!("error: {e}");
        return 1;
    }
    match exit.load(Ordering::SeqCst) {
        -1 => 1,
        c => c,
    }
}

/// Release builds on Windows have no console of their own: write to the terminal we were started from.
#[cfg(windows)]
fn attach_console() {
    use windows_sys::Win32::System::Console::{AttachConsole, ATTACH_PARENT_PROCESS};
    unsafe {
        AttachConsole(ATTACH_PARENT_PROCESS);
    }
}
#[cfg(not(windows))]
fn attach_console() {}
