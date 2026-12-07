use crate::lock::{lock_now, unlock_open};
use crate::runtime::Core;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use crate::machine::State;
use crate::store::write_json;
use tahta_common::{evaluate, sha256_hex, Context, Verdict};

pub(crate) fn decide(core: &Core, command: &Value) -> (bool, String) {
    let kind = command["type"].as_str().unwrap_or_default();
    let token = command["token"].as_str().unwrap_or_default();
    if kind != "unlock" && kind != "lock" && kind != "uninstall" && kind != "update" {
        return (false, "bad_type".into());
    }
    let mut rt = core.runtime();
    let Some(config) = rt.identity.as_ref().and_then(|identity| identity.config.clone()) else {
        return (false, "no_config".into());
    };
    let board_id = rt.identity.as_ref().and_then(|identity| identity.board_id.clone()).unwrap_or_default();
    let allowed = [kind];
    let context = Context {
        allowed_types: &allowed,
        public_keys: &config.signing_keys,
        now_seconds: core.clock.now() / 1000,
        board_id: &board_id,
        serial_hash: None,
        revoked: &rt.revoked,
        clock_trusted: core.clock.trusted(),
    };
    match evaluate(token, &context) {
        Verdict::Rejected { reason, .. } => (false, reason.to_string()),
        Verdict::Accepted(payload) => {
            if kind == "update" && !crate::update::manifest_from_command(command)
                .is_some_and(|manifest| payload.update_hash.as_deref() == Some(&crate::update::manifest_hash(&manifest)))
            {
                return (false, "update_manifest_invalid".into());
            }
            if kind != "update" && !rt.seen_jtis.insert(payload.jti.clone()) {
                return (false, "replayed".into());
            }
            match payload.typ.as_str() {
                "unlock" => unlock_open(&mut rt, &core.clock),
                "lock" => lock_now(&mut rt),
                _ => {}
            }
            (true, String::new())
        }
    }
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Receipt {
    token_hash: String,
    accepted: bool,
    reason: String,
    at: i64,
}

pub fn handle_command(core: &Core, command: &Value) -> bool {
    let Some(identity) = core.runtime().identity.clone() else { return false; };
    let Some(id) = command["id"].as_str().filter(|id| !id.is_empty()) else { return false; };
    if id.len() > 80 || !id.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-') { return false; }
    let kind = command["type"].as_str().unwrap_or_default();
    let token_hash = sha256_hex(command["token"].as_str().unwrap_or_default().as_bytes());
    let mut receipts = core.receipts.lock().unwrap_or_else(|error| error.into_inner());
    let Some(receipts) = receipts.as_mut() else {
        core.diagnostics.failure("command_storage_failed", "receipts_unavailable", json!({ "commandId": id }));
        return false;
    };
    let cutoff = core.clock.now().saturating_sub(3_600_000);
    receipts.retain(|_, receipt| receipt.at >= cutoff);
    if !receipts.contains_key(id) {
        core.diagnostics.event("command_received", json!({ "commandId": id }));
        let (mut accepted, mut reason) = decide(core, command);
        if accepted && kind == "update" {
            let scheduled = crate::update::manifest_from_command(command).ok_or("update_manifest_invalid")
                .and_then(|manifest| core.updater.schedule(manifest, Some(id)));
            if let Err(error) = scheduled {
                if error == "update_busy" || error == "update_storage" {
                    core.diagnostics.failure("update_schedule", error, json!({ "commandId": id }));
                    return false;
                }
                accepted = false;
                reason = error.into();
            }
        }
        let at = core.clock.now();
        receipts.insert(id.into(), Receipt { token_hash: token_hash.clone(), accepted, reason, at });
    }
    let Some(receipt) = receipts.get(id).filter(|receipt| receipt.token_hash == token_hash) else { return false; };
    if let Err(error) = write_json(&core.data_dir.join("command-receipts.json"), receipts) {
        core.diagnostics.failure("command_storage_failed", &format!("{:?}", error.kind()), json!({ "commandId": id }));
        return false;
    }
    let state = if core.runtime().state == State::Unlocked { "unlocked" } else { "locked" };
    match core.api.acknowledge(&identity, id, receipt.accepted, &receipt.reason, state) {
        Ok(()) => {}
        Err(error) if kind == "uninstall" && receipt.accepted && error.status == 410 && error.code.as_deref() == Some("board_gone") => {}
        Err(error) => {
            core.diagnostics.failure("command_ack_failed", &error.to_string(), json!({ "commandId": id, "response": error.diagnostic_fields() }));
            return false;
        }
    }
    core.diagnostics.event("command_acknowledged", json!({ "commandId": id, "accepted": receipt.accepted, "reason": receipt.reason }));
    if receipt.accepted && kind == "uninstall" { (core.on_uninstall)(); }
    receipt.accepted
}
