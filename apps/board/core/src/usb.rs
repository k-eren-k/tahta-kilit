use crate::events::BoardEvent;
use crate::lock::{set_notice, unlock_open};
use crate::machine::State;
use crate::runtime::Core;
use crate::usb_drives::normalize_serial;
use std::collections::HashSet;
use std::path::Path;
use tahta_common::{evaluate, sha256_hex, Context, Verdict};

const MAX_FAILURES: u32 = 5;
const BLOCK_MS: i64 = 60_000;
const MAX_KEY_BYTES: u64 = 4096;

pub fn default_read_key_file(mountpoint: &str) -> Option<String> {
    let base = Path::new(mountpoint);
    let candidates = [
        base.join(".tahtakilit").join("anahtar.tkk"),
        base.join("tahtakilit").join("anahtar.tkk"),
        base.join("anahtar.tkk"),
    ];
    for path in candidates {
        let Ok(meta) = std::fs::metadata(&path) else {
            continue;
        };
        if meta.is_file() && meta.len() > 0 && meta.len() <= MAX_KEY_BYTES {
            if let Ok(content) = std::fs::read_to_string(&path) {
                return Some(content);
            }
        }
    }
    None
}

struct Entry {
    serial: String,
    mountpoint: String,
}

impl Entry {
    fn id(&self) -> String {
        format!("{}|{}", self.serial, self.mountpoint)
    }
}

fn claim(core: &Core, entry: &Entry) -> Option<bool> {
    let mut rt = core.runtime();
    if rt.state != State::Locked {
        return None;
    }
    if rt.usb.processed.contains(&entry.id()) {
        return Some(false);
    }
    if core.clock.now() < rt.usb.blocked_until {
        set_notice(&mut rt, &core.clock, "usb_blocked");
        return None;
    }
    Some(true)
}

fn mark_processed(core: &Core, entry: &Entry) {
    core.runtime().usb.processed.insert(entry.id());
}

fn record(core: &Core, action: &str, jti: &str, reason: &str) {
    match core.events.push(BoardEvent { action: action.into(), at: core.clock.now(), jti: jti.into(), reason: reason.into() }) {
        Ok(0) => {}
        Ok(dropped) => core.diagnostics.failure("audit_queue_full", "capacity", serde_json::json!({ "dropped": dropped })),
        Err(error) => core.diagnostics.failure("audit_enqueue_failed", &format!("{:?}", error.kind()), serde_json::json!({})),
    }
}

fn try_drive(core: &Core, entry: &Entry, content: &str) {
    let mut rt = core.runtime();
    let Some(config) = rt.identity.as_ref().and_then(|identity| identity.config.clone()) else {
        core.diagnostics.failure("usb_denied", "no_config", serde_json::json!({}));
        return;
    };
    if !rt.revocations_ready {
        core.diagnostics.failure("usb_denied", "revocations_unavailable", serde_json::json!({}));
        set_notice(&mut rt, &core.clock, "usb_denied");
        return;
    }
    let board_id = rt.identity.as_ref().and_then(|identity| identity.board_id.clone()).unwrap_or_default();
    let serial_hash = sha256_hex(normalize_serial(&entry.serial).as_bytes());
    let context = Context {
        allowed_types: &["usb"],
        public_keys: &config.signing_keys,
        now_seconds: core.clock.now() / 1000,
        board_id: &board_id,
        serial_hash: Some(&serial_hash),
        revoked: &rt.revoked,
        clock_trusted: core.clock.trusted(),
    };
    match evaluate(content, &context) {
        Verdict::Accepted(payload) => {
            rt.usb.failures = 0;
            record(core, "usb_unlock", &payload.jti, "");
            unlock_open(&mut rt, &core.clock);
        }
        Verdict::Rejected { reason, payload } => {
            rt.usb.failures += 1;
            if rt.usb.failures >= MAX_FAILURES {
                rt.usb.failures = 0;
                rt.usb.blocked_until = core.clock.now() + BLOCK_MS;
            }
            let jti = payload.map(|item| item.jti).unwrap_or_default();
            record(core, "usb_unlock_failed", &jti, reason);
            core.diagnostics.failure("usb_denied", reason, serde_json::json!({}));
            set_notice(&mut rt, &core.clock, "usb_denied");
        }
    }
}

pub fn usb_step(core: &Core) {
    {
        let rt = core.runtime();
        if rt.state != State::Locked
            || !rt
                .identity
                .as_ref()
                .is_some_and(|identity| identity.is_paired())
        {
            return;
        }
    }
    let mut found = Vec::new();
    for drive in core.usb_provider.list() {
        for mountpoint in &drive.mountpoints {
            found.push(Entry { serial: drive.serial.clone(), mountpoint: mountpoint.clone() });
        }
    }
    let present: HashSet<String> = found.iter().map(Entry::id).collect();
    core.runtime().usb.processed.retain(|id| present.contains(id));
    for entry in &found {
        match claim(core, entry) {
            None => return,
            Some(false) => continue,
            Some(true) => {}
        }
        if let Some(content) = (core.read_key)(&entry.mountpoint) {
            mark_processed(core, entry);
            try_drive(core, entry, &content);
        }
        if core.runtime().state != State::Locked {
            return;
        }
    }
}
