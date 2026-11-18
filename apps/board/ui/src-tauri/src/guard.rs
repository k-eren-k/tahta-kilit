use serde_json::Value;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Manager, Window, WindowEvent};

#[cfg(windows)]
use crate::winlock;

static HIDE_PENDING: AtomicBool = AtomicBool::new(false);
const UNLOCK_ANIMATION: Duration = Duration::from_millis(80);

fn show_locked(window: &tauri::WebviewWindow) {
    let _ = window.set_ignore_cursor_events(false);
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_fullscreen(true);
    let _ = window.set_focus();
}

pub fn prepare(app: &AppHandle) {
    #[cfg(windows)]
    {
        winlock::remove_legacy_autostart();
        winlock::release_policies();
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_cursor_visible(true);
        let _ = window.set_minimizable(false);
        let _ = window.set_resizable(false);
        show_locked(&window);
    }
}

fn on_unlocked(window: tauri::WebviewWindow) {
    let _ = window.set_ignore_cursor_events(true);
    let _ = window.set_always_on_top(false);
    if !HIDE_PENDING.swap(true, Ordering::SeqCst) {
        std::thread::spawn(move || {
            std::thread::sleep(UNLOCK_ANIMATION);
            if HIDE_PENDING.swap(false, Ordering::SeqCst) {
                let _ = window.set_always_on_top(false);
                let _ = window.set_fullscreen(false);
                let _ = window.hide();
            }
        });
    }
}

fn on_locked(window: &tauri::WebviewWindow) {
    HIDE_PENDING.store(false, Ordering::SeqCst);
    show_locked(window);
}

fn on_pairing(window: &tauri::WebviewWindow) {
    HIDE_PENDING.store(false, Ordering::SeqCst);
    show_locked(window);
}

pub fn apply(app: &AppHandle, view: &Value) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    match view["screen"].as_str() {
        Some("unlocked") => on_unlocked(window),
        Some("pairing") => on_pairing(&window),
        _ => on_locked(&window),
    }
}

pub fn on_event(_window: &Window, event: &WindowEvent) {
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            crate::source::lock_board();
        }
        WindowEvent::Destroyed => {
            crate::source::lock_board();
        }
        _ => {}
    }
}
