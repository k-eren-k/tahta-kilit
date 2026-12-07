use crate::api::ApiError;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;
use std::time::{Duration, Instant};

const REPEAT_INTERVAL: Duration = Duration::from_secs(60);

pub struct Diagnostics {
    state: Mutex<HashMap<(&'static str, String), (Instant, u64)>>,
    #[cfg(windows)]
    file: std::path::PathBuf,
}

impl Diagnostics {
    pub fn new(_data_dir: &Path) -> Self {
        Self { state: Mutex::new(HashMap::new()), #[cfg(windows)] file: _data_dir.join("connection.log") }
    }

    pub fn failure(&self, event: &'static str, kind: &str, fields: Value) {
        let now = Instant::now();
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        state.retain(|_, (last, _)| now.duration_since(*last) < REPEAT_INTERVAL * 10);
        let key = (event, kind.to_owned());
        let suppressed = match state.get_mut(&key) {
            Some((last, count)) if now.duration_since(*last) < REPEAT_INTERVAL => {
                *count = count.saturating_add(1);
                return;
            }
            Some((_, count)) => *count,
            None => 0,
        };
        state.insert(key, (now, 0));
        self.write(event, json!({ "kind": kind, "suppressed": suppressed, "context": fields }));
    }

    pub fn event(&self, event: &'static str, fields: Value) {
        let _guard = self.state.lock().unwrap_or_else(|error| error.into_inner());
        self.write(event, fields);
    }

    pub(crate) fn network_failure(&self, error: &ApiError) {
        self.failure("network_failure", &error.to_string(), error.diagnostic_fields());
    }

    pub(crate) fn network_recovered(&self) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        let last = state.len();
        state.retain(|(event, _), _| *event != "network_failure");
        if state.len() != last {
            self.write("network_recovered", json!({ "message": "Tahta API bağlantısı yeniden kuruldu" }));
        }
    }

    fn write(&self, event: &'static str, fields: Value) {
        let line = json!({
            "time": chrono::Utc::now().to_rfc3339(),
            "component": "board",
            "version": env!("CARGO_PKG_VERSION"),
            "build": option_env!("TAHTA_BUILD_SHA"),
            "os": std::env::consts::OS,
            "event": event,
            "fields": fields,
        });
        #[cfg(not(windows))]
        eprintln!("{line}");
        #[cfg(windows)]
        if self.append(&line.to_string()).is_err() {
            eprintln!("{line}");
        }
    }

    #[cfg(windows)]
    fn append(&self, message: &str) -> std::io::Result<()> {
        use std::fs::{self, OpenOptions};
        use std::io::Write;
        const MAX_LOG_BYTES: u64 = 128 * 1024;
        if let Some(directory) = self.file.parent() {
            fs::create_dir_all(directory)?;
        }
        if fs::metadata(&self.file).is_ok_and(|info| info.len() >= MAX_LOG_BYTES) {
            fs::rename(&self.file, self.file.with_extension("log.1"))?;
        }
        let mut file = OpenOptions::new().create(true).append(true).open(&self.file)?;
        writeln!(file, "{message}")
    }
}
