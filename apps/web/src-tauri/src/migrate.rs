//! The app was called ProjectBoard (bundle id `app.projectboard.desktop`). Its data folder moves with the
//! bundle id, so on the first launch as Boardpond, copy the old folder over: the data file, plugin settings
//! (files `projectboard_*.json` become `boardpond_*.json`) and attachment files. The old folder is left as is.
use std::fs;
use std::io;
use std::path::Path;

const OLD_ID: &str = "app.projectboard.desktop";
const OLD_PREFIX: &str = "projectboard_";
const NEW_PREFIX: &str = "boardpond_";
const DATA_FILE: &str = "boardpond_data.json";

pub fn from_projectboard(new_dir: &Path) {
    let Some(old_dir) = new_dir.parent().map(|p| p.join(OLD_ID)) else { return };
    if new_dir.join(DATA_FILE).exists() || !old_dir.join("projectboard_data.json").exists() {
        return;
    }
    if let Err(e) = copy_dir(&old_dir, new_dir, true) {
        eprintln!("[boardpond] could not move data from {}: {e}", old_dir.display());
    }
}

fn copy_dir(from: &Path, to: &Path, top: bool) -> io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.ends_with(".lock") || name.ends_with(".tmp") {
            continue;
        }
        let target = match name.strip_prefix(OLD_PREFIX) {
            Some(rest) if top => format!("{NEW_PREFIX}{rest}"),
            _ => name.clone(),
        };
        let (src, dst) = (entry.path(), to.join(&target));
        if entry.file_type()?.is_dir() {
            copy_dir(&src, &dst, false)?;
        } else if !dst.exists() {
            fs::copy(&src, &dst)?;
        }
    }
    Ok(())
}
