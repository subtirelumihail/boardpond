// Prevents an extra console window on Windows in release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // `Boardpond <command> …` (or the `boardpond` command on PATH) runs the CLI, no window.
    let args = boardpond_lib::cli::args();
    if !args.is_empty() {
        std::process::exit(boardpond_lib::cli::run(args));
    }
    boardpond_lib::run()
}
