#[cfg(feature = "embedded")]
mod embedded;
#[cfg(all(unix, not(feature = "embedded")))]
mod socket;

use tauri::AppHandle;

#[cfg(feature = "embedded")]
pub fn start(app: AppHandle) {
    embedded::start(app);
}

#[cfg(all(unix, not(feature = "embedded")))]
pub fn start(app: AppHandle) {
    socket::start(app);
}

#[cfg(all(not(unix), not(feature = "embedded")))]
pub fn start(_app: AppHandle) {
    compile_error!("Windows sürümü --features embedded ile derlenmelidir");
}

#[cfg(feature = "embedded")]
pub fn submit_code(code: &str) {
    embedded::submit_code(code);
}

#[cfg(all(unix, not(feature = "embedded")))]
pub fn submit_code(code: &str) {
    socket::submit_code(code);
}

#[cfg(all(not(unix), not(feature = "embedded")))]
pub fn submit_code(_code: &str) {}

#[cfg(feature = "embedded")]
pub fn lock_board() {
    embedded::lock_board();
}

#[cfg(all(unix, not(feature = "embedded")))]
pub fn lock_board() {
    socket::lock_board();
}

#[cfg(all(not(unix), not(feature = "embedded")))]
pub fn lock_board() {}

pub fn report_window(screen: &str, applied: bool) {
    #[cfg(feature = "embedded")]
    embedded::report_window(screen, applied);
    #[cfg(all(unix, not(feature = "embedded")))]
    socket::report_window(screen, applied);
}
