use crate::daemon::{Daemon, View};
use std::io::{BufRead, BufReader, Write};
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::Path;
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

const PUSH_INTERVAL_MS: u64 = 50;

fn encode(view: &View) -> Vec<u8> {
    let mut line = serde_json::to_vec(view).unwrap_or_default();
    line.push(b'\n');
    line
}

fn stream_views(daemon: Arc<Daemon>, mut stream: UnixStream) {
    let mut last: Option<View> = None;
    let mut sent = Instant::now();
    loop {
        let current = daemon.view();
        if last.as_ref() != Some(&current) || sent.elapsed() >= Duration::from_secs(1) {
            if stream.write_all(&encode(&current)).is_err() {
                return;
            }
            last = Some(current);
            sent = Instant::now();
        }
        thread::sleep(Duration::from_millis(PUSH_INTERVAL_MS));
    }
}

fn read_requests(daemon: Arc<Daemon>, stream: UnixStream) {
    for line in BufReader::new(stream).lines() {
        let Ok(line) = line else {
            return;
        };
        let value: serde_json::Value = serde_json::from_str(&line).unwrap_or_default();
        if let Some(code) = value["code"].as_str() {
            daemon.submit_code(code);
        }
        if value["lock"].as_bool() == Some(true) {
            daemon.lock();
        }
        if let (Some(screen), Some(applied)) = (value["window"]["screen"].as_str(), value["window"]["applied"].as_bool()) {
            daemon.report_window(screen, applied);
        }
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
            let writer = Arc::clone(&daemon);
            let reader = Arc::clone(&daemon);
            if let Ok(clone) = stream.try_clone() {
                thread::spawn(move || read_requests(reader, clone));
            }
            thread::spawn(move || stream_views(writer, stream));
        }
    });
    Ok(())
}
