use crate::store::{read_json, remove_file, write_json};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

const MAX_QUEUED: usize = 500;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BoardEvent {
    pub action: String,
    pub at: i64,
    pub jti: String,
    pub reason: String,
}

pub struct EventQueue {
    file: PathBuf,
}

impl EventQueue {
    pub fn new(directory: &Path) -> Self {
        Self { file: directory.join("event-queue.json") }
    }

    pub fn push(&self, event: BoardEvent) {
        let mut list = self.all();
        list.push(event);
        let start = list.len().saturating_sub(MAX_QUEUED);
        let _ = write_json(&self.file, &list[start..]);
    }

    pub fn all(&self) -> Vec<BoardEvent> {
        read_json(&self.file).unwrap_or_default()
    }

    pub fn clear(&self) {
        remove_file(&self.file);
    }
}
