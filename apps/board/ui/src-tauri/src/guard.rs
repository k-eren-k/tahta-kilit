use serde_json::Value;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Manager, Window, WindowEvent};

#[cfg(target_os = "linux")]
use crate::linuxlock;
#[cfg(windows)]
use crate::winlock;

static HIDE_PENDING: AtomicBool = AtomicBool::new(false);
static ENFORCING: AtomicBool = AtomicBool::new(true);
const UNLOCK_ANIMATION: Duration = Duration::from_millis(80);
const ENFORCE_EVERY: Duration = Duration::from_millis(100);

fn cover_monitor(window: &tauri::WebviewWindow) {
    if let Ok(Some(monitor)) = window.current_monitor().or_else(|_| window.primary_monitor()) {
        let _ = window.set_position(*monitor.position());
        let _ = window.set_size(*monitor.size());
    }
}

#[cfg(windows)]
fn enforce_os_lock(window: &tauri::WebviewWindow) {
    let hwnd = window.hwnd().ok().map(|handle| handle.0 as _).unwrap_or(std::ptr::null_mut());
    winlock::enforce_policies(hwnd);
}

#[cfg(target_os = "linux")]
fn enforce_os_lock(window: &tauri::WebviewWindow) {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    if let Ok(handle) = window.window_handle() {
        if let RawWindowHandle::Xlib(xlib) = handle.as_raw() {
            linuxlock::grab_keyboard(xlib.window);
        }
    }
}

#[cfg(not(any(windows, target_os = "linux")))]
fn enforce_os_lock(_window: &tauri::WebviewWindow) {}

#[cfg(windows)]
fn release_os_lock() {
    winlock::release_policies();
}

#[cfg(target_os = "linux")]
fn release_os_lock() {
    linuxlock::ungrab_keyboard();
}

#[cfg(not(any(windows, target_os = "linux")))]
fn release_os_lock() {}

fn show_locked(window: &tauri::WebviewWindow) {
    let _ = window.set_ignore_cursor_events(false);
    let _ = window.unminimize();
    let _ = window.show();
    cover_monitor(window);
    let _ = window.set_fullscreen(true);
    let _ = window.set_always_on_top(true);
    let _ = window.set_focus();
    enforce_os_lock(window);
}

fn enforce_loop(window: tauri::WebviewWindow) {
    std::thread::spawn(move || loop {
        std::thread::sleep(ENFORCE_EVERY);
        let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            if !ENFORCING.load(Ordering::SeqCst) {
                return;
            }
            let visible = window.is_visible().unwrap_or(false);
            let fullscreen = window.is_fullscreen().unwrap_or(false);
            let minimized = window.is_minimized().unwrap_or(false);
            let focused = window.is_focused().unwrap_or(false);
            if !visible || !fullscreen || minimized || !focused {
                let _ = window.unminimize();
                show_locked(&window);
            }
            let _ = window.set_always_on_top(true);
        }));
    });
}

pub fn prepare(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_cursor_visible(true);
        let _ = window.set_closable(false);
        let _ = window.set_minimizable(false);
        let _ = window.set_resizable(false);
        #[cfg(windows)]
        winlock::remove_legacy_autostart();
        show_locked(&window);
        enforce_loop(window);
    }
}

fn on_unlocked(window: tauri::WebviewWindow) {
    ENFORCING.store(false, Ordering::SeqCst);
    release_os_lock();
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
    ENFORCING.store(true, Ordering::SeqCst);
    show_locked(window);
}

fn on_pairing(window: &tauri::WebviewWindow) {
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
        WindowEvent::Focused(false) | WindowEvent::Moved(_) | WindowEvent::Resized(_) => {
            if ENFORCING.load(Ordering::SeqCst) {
                if let Some(webview) = window.app_handle().get_webview_window(window.label()) {
                    show_locked(&webview);
                }
            }
        }
        WindowEvent::Destroyed => {
            release_os_lock();
            crate::source::lock_board();
        }
        _ => {}
    }
}
