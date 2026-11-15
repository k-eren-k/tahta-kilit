use std::sync::Mutex;
use x11_dl::xlib::{Display, GrabModeAsync, Xlib};

static STATE: Mutex<Option<X11Grab>> = Mutex::new(None);

struct X11Grab {
    xlib: Xlib,
    display: usize,
}

pub fn grab_keyboard(window_id: u64) {
    if window_id == 0 {
        return;
    }
    let mut guard = STATE.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    if let Some(existing) = guard.as_ref() {
        unsafe {
            let dpy = existing.display as *mut Display;
            (existing.xlib.XGrabKeyboard)(dpy, window_id, 1, GrabModeAsync, GrabModeAsync, 0);
            (existing.xlib.XFlush)(dpy);
        }
        return;
    }
    let Ok(xlib) = Xlib::open() else {
        return;
    };
    unsafe {
        let dpy = (xlib.XOpenDisplay)(std::ptr::null());
        if dpy.is_null() {
            return;
        }
        (xlib.XGrabKeyboard)(dpy, window_id, 1, GrabModeAsync, GrabModeAsync, 0);
        (xlib.XFlush)(dpy);
        *guard = Some(X11Grab { xlib, display: dpy as usize });
    }
}

pub fn ungrab_keyboard() {
    let mut guard = STATE.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let Some(existing) = guard.take() else {
        return;
    };
    unsafe {
        let dpy = existing.display as *mut Display;
        (existing.xlib.XUngrabKeyboard)(dpy, 0);
        (existing.xlib.XFlush)(dpy);
        (existing.xlib.XCloseDisplay)(dpy);
    }
}
