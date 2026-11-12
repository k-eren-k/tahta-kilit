use serde_json::Value;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Manager, Window, WindowEvent};

#[cfg(windows)]
use crate::winlock;

static HIDE_PENDING: AtomicBool = AtomicBool::new(false);
static ENFORCING: AtomicBool = AtomicBool::new(true);
const UNLOCK_ANIMATION: Duration = Duration::from_millis(350);
const ENFORCE_EVERY: Duration = Duration::from_millis(400);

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

fn enforce_loop(window: tauri::WebviewWindow) {
    std::thread::spawn(move || loop {
        std::thread::sleep(ENFORCE_EVERY);
        if !ENFORCING.load(Ordering::SeqCst) {
            continue;
        }
        #[cfg(windows)]
        {
            static POLICY_TICK: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
            if POLICY_TICK.fetch_add(1, Ordering::SeqCst) % 12 == 0 {
                winlock::apply_policies();
            }
        }
        let visible = window.is_visible().unwrap_or(false);
        let fullscreen = window.is_fullscreen().unwrap_or(false);
        let minimized = window.is_minimized().unwrap_or(false);
        if !visible || !fullscreen || minimized {
            let _ = window.unminimize();
            show_locked(&window);
        }
        let _ = window.set_always_on_top(true);
        if !window.is_focused().unwrap_or(false) {
            let _ = window.set_focus();
        }
    });
}

pub fn prepare(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_cursor_visible(false);
        let _ = window.set_closable(false);
        let _ = window.set_minimizable(false);
        let _ = window.set_resizable(false);
        show_locked(&window);
        #[cfg(windows)]
        {
            winlock::remove_legacy_autostart();
            winlock::apply_policies();
        }
        enforce_loop(window);
    }
}

fn on_unlocked(window: tauri::WebviewWindow) {
    ENFORCING.store(false, Ordering::SeqCst);
    #[cfg(windows)]
    winlock::release_policies();
    if !HIDE_PENDING.swap(true, Ordering::SeqCst) {
        std::thread::spawn(move || {
            std::thread::sleep(UNLOCK_ANIMATION);
            if HIDE_PENDING.swap(false, Ordering::SeqCst) {
                let _ = window.hide();
            }
        });
    }
}

fn on_locked(window: &tauri::WebviewWindow) {
    #[cfg(windows)]
    winlock::apply_policies();
    HIDE_PENDING.store(false, Ordering::SeqCst);
    ENFORCING.store(true, Ordering::SeqCst);
    show_locked(window);
}

fn on_pairing(window: &tauri::WebviewWindow) {
    #[cfg(windows)]
    winlock::apply_policies();
    HIDE_PENDING.store(false, Ordering::SeqCst);
    ENFORCING.store(true, Ordering::SeqCst);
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

pub fn on_event(window: &Window, event: &WindowEvent) {
    match event {
        WindowEvent::CloseRequested { api, .. } => api.prevent_close(),
        WindowEvent::Focused(false) => {
            if window.is_visible().unwrap_or(false) && ENFORCING.load(Ordering::SeqCst) {
                let _ = window.set_focus();
            }
        }
        _ => {}
    }
}
