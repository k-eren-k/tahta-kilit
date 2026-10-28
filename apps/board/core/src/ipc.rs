use crate::daemon::{Daemon, View};
use std::io::Write;
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::Path;
use std::sync::Arc;
use std::thread;
use std::time::Duration;

const PUSH_INTERVAL_MS: u64 = 200;

fn encode(view: &View) -> Vec<u8> {
    let mut line = serde_json::to_vec(view).unwrap_or_default();
    line.push(b'\n');
    line
}

fn stream_views(daemon: Arc<Daemon>, mut stream: UnixStream) {
    let mut last: Option<View> = None;
    loop {
        let current = daemon.view();
        if last.as_ref() != Some(&current) {
            if stream.write_all(&encode(&current)).is_err() {
                return;
            }
            last = Some(current);
        }
        thread::sleep(Duration::from_millis(PUSH_INTERVAL_MS));
    }
}

pub fn serve(daemon: Arc<Daemon>, path: &Path) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let _ = std::fs::remove_file(path);
    let listener = UnixListener::bind(path)?;
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o666))?;
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let daemon = Arc::clone(&daemon);
            thread::spawn(move || stream_views(daemon, stream));
        }
    });
    Ok(())
}
