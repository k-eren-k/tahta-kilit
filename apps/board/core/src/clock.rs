use crate::store::{read_json, write_json};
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
}

#[derive(Clone)]
pub struct Clock {
    inner: Arc<Mutex<Inner>>,
    system_now: NowFn,
    file: PathBuf,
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
        let saved = read_json::<Saved>(&file).unwrap_or_default();
        Self {
            inner: Arc::new(Mutex::new(Inner { saved, last_saved_at: 0 })),
            system_now,
            file,
        }
    }

    fn guard(&self) -> std::sync::MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub fn now(&self) -> i64 {
        (self.system_now)() + self.guard().saved.offset
    }

    pub fn trusted(&self) -> bool {
        let known = self.guard().saved.last_known;
        self.now() >= known - TOLERANCE_MS
    }

    fn save(&self, inner: &mut Inner, force: bool) {
        let system = (self.system_now)();
        if !force && system - inner.last_saved_at < SAVE_INTERVAL_MS {
            return;
        }
        inner.last_saved_at = system;
        let _ = write_json(&self.file, &inner.saved);
    }

    pub fn observe_server_time(&self, server_ms: i64) {
        let mut inner = self.guard();
        let offset = server_ms - (self.system_now)();
        let shifted = (offset - inner.saved.offset).abs() > OFFSET_SAVE_MS;
        inner.saved.offset = offset;
        inner.saved.last_known = server_ms;
        self.save(&mut inner, shifted);
    }

    pub fn touch(&self) {
        let now = self.now();
        let mut inner = self.guard();
        inner.saved.last_known = inner.saved.last_known.max(now);
        self.save(&mut inner, false);
    }
}
