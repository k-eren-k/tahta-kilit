use std::path::PathBuf;
use std::sync::Arc;
use std::thread;
use std::time::Duration;
use tahta_board_core::{default_api_url, ipc, Daemon, DaemonOptions};

const DEFAULT_DATA_DIR: &str = "/var/lib/tahtakilit";
const DEFAULT_SOCKET: &str = "/run/tahtakilit/ui.sock";

fn setting(name: &str, fallback: &str) -> String {
    match std::env::var(name) {
        Ok(value) if !value.trim().is_empty() => value.trim().to_string(),
        _ => fallback.to_string(),
    }
}

pub fn run() {
    let api_url = setting("API_URL", &default_api_url());
    let data_dir = PathBuf::from(setting("DATA_DIR", DEFAULT_DATA_DIR));
    let socket = PathBuf::from(setting("SOCKET_PATH", DEFAULT_SOCKET));
    let daemon = Arc::new(Daemon::new(DaemonOptions::new(&api_url, data_dir)));
    if let Err(error) = ipc::serve(Arc::clone(&daemon), &socket) {
        eprintln!("Soket açılamadı ({}): {error}", socket.display());
        std::process::exit(1);
    }
    daemon.start();
    println!("Tahta servisi başladı (API {api_url}, soket {})", socket.display());
    loop {
        thread::sleep(Duration::from_secs(3600));
    }
}
