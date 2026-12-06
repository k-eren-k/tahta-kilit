pub mod api;
pub mod clock;
pub mod code_entry;
pub mod command;
mod connection_log;
pub use connection_log::Diagnostics;
#[cfg(test)]
mod connection_tests;
pub mod daemon;
pub mod events;
pub mod http;
pub mod identity;
#[cfg(unix)]
pub mod ipc;
pub mod lock;
pub mod machine;
pub mod pacing;
pub mod pairing;
pub mod poll;
pub mod runtime;
pub mod schedule;
pub mod store;
pub mod uninstall;
pub mod update;
pub mod usb;
pub mod usb_drives;

pub use daemon::{Daemon, DaemonOptions, View};
pub use machine::State;

const FALLBACK_API_URL: &str = "http://localhost:3000";

pub fn default_api_url() -> String {
    let built_in = env!("TAHTA_DEFAULT_API_URL");
    if built_in.is_empty() { FALLBACK_API_URL.to_string() } else { built_in.to_string() }
}
