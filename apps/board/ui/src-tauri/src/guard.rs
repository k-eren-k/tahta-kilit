use tauri::{AppHandle, Manager, Window, WindowEvent};

#[cfg(windows)]
use crate::winlock;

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
    }
    let _ = apply(app, "locked");
}

pub fn apply(app: &AppHandle, screen: &str) -> tauri::Result<bool> {
    let Some(window) = app.get_webview_window("main") else { return Ok(false); };
    if screen == "unlocked" {
        if window.is_visible()? {
            window.set_ignore_cursor_events(true)?;
            window.set_always_on_top(false)?;
            window.set_fullscreen(false)?;
            window.hide()?;
        }
        return Ok(!window.is_visible()?);
    }
    window.set_ignore_cursor_events(false)?;
    if !window.is_visible()? || !window.is_fullscreen()? {
        window.unminimize()?;
        window.show()?;
        window.set_fullscreen(true)?;
        window.set_focus()?;
    }
    Ok(window.is_visible()? && window.is_fullscreen()?)
}

pub fn on_event(_window: &Window, event: &WindowEvent) {
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            crate::source::lock_board();
        }
        WindowEvent::Destroyed => crate::source::lock_board(),
        _ => {},
    }
}
