use crate::{locked_offline, publish, Shared};
use serde_json::Value;
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixStream;
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Manager};

const DEFAULT_SOCKET: &str = "/run/tahtakilit/ui.sock";
const RETRY_MS: u64 = 1000;
static WRITER: Mutex<Option<UnixStream>> = Mutex::new(None);

pub fn submit_code(code: &str) {
    let mut writer = WRITER.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    if let Some(stream) = writer.as_mut() {
        let line = format!("{}\n", serde_json::json!({ "code": code }));
        let _ = stream.write_all(line.as_bytes());
    }
}

pub fn lock_board() {
    let mut writer = WRITER.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    if let Some(stream) = writer.as_mut() {
        let line = format!("{}\n", serde_json::json!({ "lock": true }));
        let _ = stream.write_all(line.as_bytes());
    }
}

pub fn report_window(screen: &str, applied: bool) {
    let mut writer = WRITER.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    if let Some(stream) = writer.as_mut() {
        let line = format!("{}\n", serde_json::json!({ "window": { "screen": screen, "applied": applied } }));
        let _ = stream.write_all(line.as_bytes());
    }
}


fn socket_path() -> String {
    match std::env::var("SOCKET_PATH") {
        Ok(value) if !value.trim().is_empty() => value,
        _ => DEFAULT_SOCKET.to_string(),
    }
}

fn read_session(app: &AppHandle, stream: UnixStream) {
    for line in BufReader::new(stream).lines() {
        let Ok(line) = line else {
            return;
        };
        if let Ok(view) = serde_json::from_str::<Value>(&line) {
            publish(app, view);
        }
    }
}

pub fn start(app: AppHandle) {
    thread::spawn(move || loop {
        if let Ok(stream) = UnixStream::connect(socket_path()) {
            let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
            let _ = stream.set_write_timeout(Some(Duration::from_secs(2)));
            *WRITER.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = stream.try_clone().ok();
            read_session(&app, stream);
            *WRITER.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = None;
        }
        app.state::<Shared>().failure("ipc_disconnected", "view_feed");
        publish(&app, locked_offline());
        thread::sleep(Duration::from_millis(RETRY_MS));
    });
}
