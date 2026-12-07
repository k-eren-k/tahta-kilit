use crate::store::{read_json_checked, write_json};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{atomic::{AtomicU64, Ordering}, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_QUEUED: usize = 500;
const BATCH_SIZE: usize = 100;
static EVENT_ID: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BoardEvent {
    pub action: String,
    pub at: i64,
    pub jti: String,
    pub reason: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub(crate) struct QueuedEvent {
    #[serde(default)]
    id: String,
    #[serde(flatten)]
    event: BoardEvent,
}

pub struct EventQueue {
    file: PathBuf,
    lock: Mutex<()>,
}

fn event_id() -> String {
    let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos();
    format!("{stamp:x}-{:x}-{:x}", std::process::id(), EVENT_ID.fetch_add(1, Ordering::Relaxed))
}

impl EventQueue {
    pub fn new(directory: &Path) -> Self {
        Self { file: directory.join("event-queue.json"), lock: Mutex::new(()) }
    }

    pub fn push(&self, event: BoardEvent) -> std::io::Result<usize> {
        let _guard = self.lock.lock().unwrap_or_else(|error| error.into_inner());
        let mut list = self.read()?;
        list.push(QueuedEvent { id: event_id(), event });
        let dropped = list.len().saturating_sub(MAX_QUEUED);
        write_json(&self.file, &list[dropped..])?;
        Ok(dropped)
    }

    fn read(&self) -> std::io::Result<Vec<QueuedEvent>> {
        Ok(read_json_checked(&self.file)?.unwrap_or_default())
    }

    pub(crate) fn batch(&self) -> std::io::Result<Vec<QueuedEvent>> {
        let _guard = self.lock.lock().unwrap_or_else(|error| error.into_inner());
        let mut list = self.read()?;
        let mut changed = false;
        for event in list.iter_mut().filter(|event| event.id.is_empty()) {
            event.id = event_id();
            changed = true;
        }
        if changed { write_json(&self.file, &list)?; }
        list.truncate(BATCH_SIZE);
        Ok(list)
    }

    pub(crate) fn acknowledge(&self, batch: &[QueuedEvent], accepted: usize) -> std::io::Result<()> {
        let _guard = self.lock.lock().unwrap_or_else(|error| error.into_inner());
        let ids: HashSet<_> = batch.iter().take(accepted).map(|event| event.id.as_str()).collect();
        let mut list = self.read()?;
        list.retain(|event| !ids.contains(event.id.as_str()));
        write_json(&self.file, &list)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn partial_ack_and_new_events_preserve_remainder() {
        let directory = tempfile::tempdir().unwrap();
        let queue = EventQueue::new(directory.path());
        let event = |at| BoardEvent { action: "test".into(), at, jti: String::new(), reason: String::new() };
        for at in 0..120 { queue.push(event(at)).unwrap(); }
        let first = queue.batch().unwrap();
        assert_eq!(first.len(), 100);
        queue.push(event(120)).unwrap();
        queue.acknowledge(&first, 60).unwrap();
        let remaining = queue.batch().unwrap();
        assert_eq!(remaining.len(), 61);
        assert_eq!(remaining.first().unwrap().event.at, 60);
        assert_eq!(remaining.last().unwrap().event.at, 120);
        assert_eq!(remaining[0].id, first[60].id);
    }
}
