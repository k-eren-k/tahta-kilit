use serde::de::DeserializeOwned;
use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::Path;

pub fn read_json<T: DeserializeOwned>(path: &Path) -> Option<T> {
    let text = fs::read_to_string(path).ok()?;
    serde_json::from_str(&text).ok()
}

#[cfg(unix)]
fn open_private(path: &Path) -> std::io::Result<fs::File> {
    use std::os::unix::fs::OpenOptionsExt;
    fs::OpenOptions::new().write(true).create(true).truncate(true).mode(0o600).open(path)
}

#[cfg(not(unix))]
fn open_private(path: &Path) -> std::io::Result<fs::File> {
    fs::OpenOptions::new().write(true).create(true).truncate(true).open(path)
}

pub fn write_json<T: Serialize + ?Sized>(path: &Path, value: &T) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let bytes = serde_json::to_vec(value)?;
    let temporary = path.with_extension("tmp");
    if let Ok(mut file) = open_private(&temporary) {
        if file.write_all(&bytes).is_ok() && file.sync_all().is_ok() {
            drop(file);
            if fs::rename(&temporary, path).is_ok() {
                return Ok(());
            }
        }
        remove_file(&temporary);
    }
    let mut direct = open_private(path)?;
    direct.write_all(&bytes)?;
    direct.sync_all()
}

pub fn remove_file(path: &Path) {
    let _ = fs::remove_file(path);
}
