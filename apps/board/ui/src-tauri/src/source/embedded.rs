use crate::publish;
use std::path::PathBuf;
use std::sync::{Arc, OnceLock};
use std::thread;
use std::time::{Duration, Instant};
use tahta_board_core::{default_api_url, Daemon, DaemonOptions};
use tauri::AppHandle;

const PUSH_MS: u64 = 25;
static DAEMON: OnceLock<Arc<Daemon>> = OnceLock::new();

pub fn report_window(screen: &str, applied: bool) {
    if let Some(daemon) = DAEMON.get() { daemon.report_window(screen, applied); }
}

pub fn submit_code(code: &str) {
    if let Some(daemon) = DAEMON.get() {
        daemon.submit_code(code);
    }
}

pub fn lock_board() {
    if let Some(daemon) = DAEMON.get() {
        daemon.lock();
    }
}

fn api_url() -> String {
    match std::env::var("API_URL") {
        Ok(value) if !value.trim().is_empty() => value,
        _ => default_api_url(),
    }
}

fn data_dir() -> PathBuf {
    if let Ok(path) = std::env::var("DATA_DIR") {
        return PathBuf::from(path);
    }
    let base = std::env::var("PROGRAMDATA").unwrap_or_else(|_| "/var/lib".to_string());
    PathBuf::from(base).join("TahtaKilit")
}

pub fn start(app: AppHandle) {
    let mut options = DaemonOptions::new(&api_url(), data_dir());
    #[cfg(windows)]
    {
        options.on_uninstall = Box::new(|| {
            crate::winlock::prepare_uninstall();
            tahta_board_core::uninstall::schedule();
        });
    }
    let daemon = Arc::new(Daemon::new(options));
    daemon.start();
    let _ = DAEMON.set(Arc::clone(&daemon));
    thread::spawn(move || {
        let mut last = None;
        let mut sent = Instant::now();
        loop {
            let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                let current = daemon.view();
                if last.as_ref() != Some(&current) || sent.elapsed() >= Duration::from_secs(1) {
                    publish(&app, serde_json::to_value(&current).unwrap_or_default());
                    last = Some(current);
                    sent = Instant::now();
                }
            }));
            thread::sleep(Duration::from_millis(PUSH_MS));
        }
    });
}
