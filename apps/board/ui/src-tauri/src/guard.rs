use serde_json::Value;
use tauri::{AppHandle, Manager, Window, WindowEvent};

fn cover_monitor(window: &tauri::WebviewWindow) {
    if let Ok(Some(monitor)) = window.current_monitor().or_else(|_| window.primary_monitor()) {
        let _ = window.set_position(*monitor.position());
        let _ = window.set_size(*monitor.size());
    }
}

fn show_locked(window: &tauri::WebviewWindow) {
    let _ = window.show();
    cover_monitor(window);
    let _ = window.set_fullscreen(true);
    let _ = window.set_always_on_top(true);
    let _ = window.set_focus();
}

pub fn prepare(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_cursor_visible(false);
        show_locked(&window);
    }
}

pub fn apply(app: &AppHandle, view: &Value) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    if view["screen"] == "unlocked" {
        let _ = window.hide();
    } else {
        show_locked(&window);
    }
}

pub fn on_event(window: &Window, event: &WindowEvent) {
    match event {
        WindowEvent::CloseRequested { api, .. } => api.prevent_close(),
        WindowEvent::Focused(false) => {
            if window.is_visible().unwrap_or(false) {
                let _ = window.set_focus();
            }
        }
        _ => {}
    }
}
