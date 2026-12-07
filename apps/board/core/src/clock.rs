use crate::store::{read_json_checked, write_json};
use crate::Diagnostics;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

const TOLERANCE_MS: i64 = 15 * 60 * 1000;
const SAVE_INTERVAL_MS: i64 = 30_000;
const OFFSET_SAVE_MS: i64 = 2000;

pub type NowFn = Arc<dyn Fn() -> i64 + Send + Sync>;

#[derive(Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Saved {
    offset: i64,
    last_known: i64,
}

struct Inner {
    saved: Saved,
    last_saved_at: i64,
    needs_sync: bool,
}

#[derive(Clone)]
pub struct Clock {
    inner: Arc<Mutex<Inner>>,
    system_now: NowFn,
    file: PathBuf,
    diagnostics: Arc<Diagnostics>,
}

pub fn wall_clock() -> NowFn {
    Arc::new(|| {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|elapsed| elapsed.as_millis() as i64)
            .unwrap_or(0)
    })
}

impl Clock {
    pub fn new(file: PathBuf, system_now: NowFn) -> Self {
        let diagnostics = Arc::new(Diagnostics::new(file.parent().unwrap_or_else(|| std::path::Path::new("."))));
        Self::with_diagnostics(file, system_now, diagnostics)
    }

    pub(crate) fn with_diagnostics(file: PathBuf, system_now: NowFn, diagnostics: Arc<Diagnostics>) -> Self {
        let loaded = read_json_checked::<Saved>(&file);
        if let Err(ref error) = loaded {
            diagnostics.failure("clock_read", &format!("{:?}", error.kind()), serde_json::json!({}));
        }
        let needs_sync = !matches!(loaded, Ok(Some(ref saved)) if saved.last_known > 0);
        let saved = loaded.ok().flatten().unwrap_or_default();
        Self {
            inner: Arc::new(Mutex::new(Inner { saved, last_saved_at: 0, needs_sync })),
            system_now,
            file,
            diagnostics,
        }
    }

    fn guard(&self) -> std::sync::MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub fn now(&self) -> i64 {
        (self.system_now)().saturating_add(self.guard().saved.offset)
    }

    pub fn trusted(&self) -> bool {
        let inner = self.guard();
        !inner.needs_sync && (self.system_now)().saturating_add(inner.saved.offset) >= inner.saved.last_known.saturating_sub(TOLERANCE_MS)
    }

    fn save(&self, inner: &mut Inner, force: bool) {
        let system = (self.system_now)();
        if !force && system - inner.last_saved_at < SAVE_INTERVAL_MS {
            return;
        }
        match write_json(&self.file, &inner.saved) {
            Ok(()) => inner.last_saved_at = system,
            Err(error) => self.diagnostics.failure("clock_write", &format!("{:?}", error.kind()), serde_json::json!({})),
        }
    }

    pub fn observe_server_time(&self, server_ms: i64) {
        let mut inner = self.guard();
        let offset = server_ms.saturating_sub((self.system_now)());
        let shifted = offset.abs_diff(inner.saved.offset) > OFFSET_SAVE_MS as u64 || inner.needs_sync;
        inner.saved.offset = offset;
        inner.saved.last_known = server_ms;
        inner.needs_sync = false;
        self.save(&mut inner, shifted);
    }

    pub fn touch(&self) {
        let now = self.now();
        let mut inner = self.guard();
        if inner.needs_sync { return; }
        inner.saved.last_known = inner.saved.last_known.max(now);
        self.save(&mut inner, false);
    }
}
