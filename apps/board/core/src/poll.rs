use crate::api::{ApiError, PollResponse};
use crate::command::handle_command;
use crate::machine::{Event, State};
use crate::pacing::long_poll_allowed;
use crate::runtime::Core;
use serde_json::Value;

fn send_events(core: &Core) -> Result<(), ApiError> {
    let pending = core.events.batch().map_err(|error| ApiError::storage("events/read", error))?;
    if pending.is_empty() { return Ok(()); }
    let Some(identity) = core.runtime().identity.clone() else { return Ok(()); };
    let payload = serde_json::to_value(&pending).unwrap_or(Value::Null);
    let accepted = core.api.send_events(&identity, &payload)?;
    core.events.acknowledge(&pending, accepted).map_err(|error| ApiError::storage("events/write", error))
}

fn absorb(core: &Core, response: &PollResponse) -> Result<(), ApiError> {
    core.clock.observe_server_time(response.server_time);
    let mut rt = core.runtime();
    if let (Some(identity), Some(config)) = (rt.identity.as_mut(), &response.config) {
        if identity.config.as_ref() != Some(config) {
            let mut updated = identity.clone();
            updated.class_name = config.class_name.clone();
            updated.config = Some(config.clone());
            core.identity_store.save(&updated).map_err(|error| ApiError::storage("identity/save", error))?;
            *identity = updated;
        }
    }
    if !rt.revocations_ready || rt.revoked != response.revoked_jtis {
        if let Err(error) = core.identity_store.save_revoked(&response.revoked_jtis) {
            rt.revocations_ready = false;
            return Err(ApiError::storage("revocations/save", error));
        }
        rt.revoked = response.revoked_jtis.clone();
        rt.revocations_ready = true;
    }
    rt.online = true;
    rt.failures = 0;
    Ok(())
}

fn forget_identity(core: &Core) -> Result<(), ApiError> {
    core.identity_store.clear().map_err(|error| ApiError::storage("identity/clear", error))?;
    let mut rt = core.runtime();
    rt.identity = None;
    rt.pairing = None;
    rt.online = false;
    rt.revoked.clear();
    rt.unlocked_at = 0;
    rt.unlocked_until = 0;
    rt.dispatch(Event::IdentityRemoved);
    Ok(())
}

fn poll_with_wait(core: &Core, wait_ms: u64, report_only: bool) -> Result<(), ApiError> {
    let (identity, state, until, window) = {
        let rt = core.runtime();
        (rt.identity.clone(), rt.state, rt.unlocked_until, rt.window_status)
    };
    let identity = identity.ok_or_else(ApiError::missing_identity)?;
    let label = if state == State::Unlocked { "unlocked" } else { "locked" };
    let window = window.filter(|(_, _, time)| time.elapsed().as_secs() < 5)
        .map_or(Value::Null, |(screen, applied, _)| serde_json::json!({ "screen": screen, "applied": applied }));
    let until = (until > 0 && until < crate::lock::NEVER_MS).then_some(until);
    let body = serde_json::json!({
        "state": label, "unlockedUntil": until, "waitMs": wait_ms, "reportOnly": report_only,
        "version": env!("CARGO_PKG_VERSION"), "build": option_env!("TAHTA_BUILD_SHA"), "update": core.updater.progress(), "window": window,
    });
    match core.api.poll(&identity, &body) {
        Ok(response) => {
            absorb(core, &response)?;
            if let Some(command) = response.command {
                handle_command(core, &Value::Object(command));
            }
            if let Err(error) = send_events(core) {
                core.diagnostics.failure("event_flush_failed", &error.to_string(), error.diagnostic_fields());
            }
            core.updater.retry();
            Ok(())
        }
        Err(error) if error.status == 410 && error.code.as_deref() == Some("board_gone") => {
            forget_identity(core)
        }
        Err(error) => Err(error),
    }
}

pub fn sync_state_now(core: &Core) -> Result<(), ApiError> {
    poll_with_wait(core, 0, true)
}

pub fn poll_step(core: &Core) -> Result<(), ApiError> {
    let (identity, state) = {
        let rt = core.runtime();
        (rt.identity.clone(), rt.state)
    };
    let identity = identity.ok_or_else(ApiError::missing_identity)?;
    let wait_ms = if long_poll_allowed(state, identity.config.as_ref(), core.clock.now()) { core.api.wait_ms() } else { 0 };
    poll_with_wait(core, wait_ms, false)
}
