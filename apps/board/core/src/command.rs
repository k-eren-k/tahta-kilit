use crate::lock::{lock_now, unlock_for, unlock_indefinitely};
use crate::runtime::Core;
use serde_json::Value;
use tahta_common::{evaluate, Context, Verdict};

fn decide(core: &Core, command: &Value) -> (bool, String) {
    let kind = command["type"].as_str().unwrap_or_default();
    let token = command["token"].as_str().unwrap_or_default();
    if kind != "unlock" && kind != "lock" {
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
            if !rt.seen_jtis.insert(payload.jti.clone()) {
                return (false, "replayed".into());
            }
            if payload.typ == "unlock" {
                if let Some(minutes) = payload.dur {
                    unlock_for(&mut rt, &core.clock, minutes);
                } else {
                    unlock_indefinitely(&mut rt, &core.clock);
                }
            } else {
                lock_now(&mut rt);
            }
            (true, String::new())
        }
    }
}

pub fn handle_command(core: &Core, command: &Value) {
    let (accepted, reason) = decide(core, command);
    let Some(identity) = core.runtime().identity.clone() else {
        return;
    };
    let id = command["id"].as_str().unwrap_or_default();
    let _ = core.api.acknowledge(&identity, id, accepted, &reason);
}
