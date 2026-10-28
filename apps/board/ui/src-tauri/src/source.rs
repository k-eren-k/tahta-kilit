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
