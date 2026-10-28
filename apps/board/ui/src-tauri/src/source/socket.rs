use crate::{locked_offline, publish};
use serde_json::Value;
use std::io::{BufRead, BufReader};
use std::os::unix::net::UnixStream;
use std::thread;
use std::time::Duration;
use tauri::AppHandle;

const DEFAULT_SOCKET: &str = "/run/tahtakilit/ui.sock";
const RETRY_MS: u64 = 1000;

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
            read_session(&app, stream);
        }
        publish(&app, locked_offline());
        thread::sleep(Duration::from_millis(RETRY_MS));
    });
}
