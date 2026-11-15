mod guard;
#[cfg(target_os = "linux")]
mod linuxlock;
mod source;
#[cfg(windows)]
mod winlock;

use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

pub struct Shared {
    view: Mutex<Value>,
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
    *shared.view.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = view.clone();
    guard::apply(app, &view);
    let _ = app.emit("view", view);
}

pub fn run() {
    #[cfg(windows)]
    {
        if !winlock::single_instance() {
            return;
        }
        winlock::protect_process();
    }
    tauri::Builder::default()
        .manage(Shared { view: Mutex::new(locked_offline()) })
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
