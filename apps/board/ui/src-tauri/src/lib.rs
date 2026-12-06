mod guard;
mod source;
#[cfg(windows)]
mod winlock;

use serde_json::{json, Value};
#[cfg(feature = "embedded")]
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

pub struct Shared {
    view: Mutex<Value>,
    #[cfg(feature = "embedded")]
    diagnostics: tahta_board_core::Diagnostics,
}

impl Shared {
    fn failure(&self, event: &'static str, reason: &str) {
        #[cfg(feature = "embedded")]
        self.diagnostics.failure(event, reason, json!({}));
        #[cfg(not(feature = "embedded"))]
        eprintln!("{}", json!({ "component": "board-ui", "version": env!("CARGO_PKG_VERSION"), "event": event, "reason": reason }));
    }
}

pub fn locked_offline() -> Value {
    json!({ "screen": "locked", "code": null, "className": "", "online": false, "notice": null, "unlockedUntil": null, "showTouchHint": false })
}

#[tauri::command]
fn current_view(state: tauri::State<Shared>) -> Value {
    state.view.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).clone()
}

#[tauri::command]
fn submit_code(code: String) {
    std::thread::spawn(move || source::submit_code(&code));
}

pub fn publish(app: &AppHandle, view: Value) {
    let shared = app.state::<Shared>();
    let screen = view["screen"].as_str().unwrap_or("locked");
    let applied = guard::apply(app, screen).unwrap_or(false);
    if !applied {
        shared.failure("window_apply_failed", screen);
    }
    source::report_window(screen, applied);
    let mut previous = shared.view.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    if *previous != view {
        *previous = view.clone();
        drop(previous);
        if app.emit("view", view).is_err() {
            shared.failure("window_publish_failed", "webview");
        }
    }
}

pub fn run() {
    #[cfg(target_os = "linux")]
    let _linux_lock = {
        if std::env::var_os("TAHTA_DROPPED_ROOT").is_none() {
            if let Ok(sudo_user) = std::env::var("SUDO_USER") {
                let target = sudo_user.trim();
                if !target.is_empty() && target != "root" {
                    if let Ok(exe) = std::env::current_exe() {
                        let _ = std::process::Command::new("sudo")
                            .args(["-E", "-u", target, "env", "TAHTA_DROPPED_ROOT=1"])
                            .arg(exe)
                            .spawn();
                        return;
                    }
                }
            }
        }
        for (key, value) in [
            ("WEBKIT_DISABLE_DMABUF_RENDERER", "1"),
            ("WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS", "1"),
            ("GDK_BACKEND", "x11"),
            ("NO_AT_BRIDGE", "1"),
        ] {
            if std::env::var_os(key).is_none() {
                std::env::set_var(key, value);
            }
        }
        let Ok(listener) = std::net::TcpListener::bind("127.0.0.1:47391") else {
            return;
        };
        listener
    };
    #[cfg(windows)]
    {
        if !winlock::single_instance() {
            return;
        }
    }
    #[cfg(feature = "embedded")]
    let directory = std::env::var_os("DATA_DIR").map(PathBuf::from).unwrap_or_else(|| {
        PathBuf::from(std::env::var_os("PROGRAMDATA").unwrap_or_default()).join("TahtaKilit")
    });
    tauri::Builder::default()
        .manage(Shared { view: Mutex::new(locked_offline()), #[cfg(feature = "embedded")] diagnostics: tahta_board_core::Diagnostics::new(&directory) })
        .invoke_handler(tauri::generate_handler![current_view, submit_code])
        .setup(|app| {
            guard::prepare(app.handle());
            source::start(app.handle().clone());
            Ok(())
        })
        .on_window_event(guard::on_event)
        .run(tauri::generate_context!())
        .expect("uygulama başlatılamadı");
}
