use crate::api::{ApiError, PollResponse};
use crate::command::handle_command;
use crate::machine::{Event, State};
use crate::pacing::long_poll_allowed;
use crate::runtime::Core;
use serde_json::Value;

fn flush_events(core: &Core) {
    let pending = core.events.all();
    if pending.is_empty() {
        return;
    }
    let Some(identity) = core.runtime().identity.clone() else {
        return;
    };
    let payload = serde_json::to_value(&pending).unwrap_or(Value::Null);
    if core.api.send_events(&identity, &payload).is_ok() {
        core.events.clear();
    }
}

fn absorb(core: &Core, response: &PollResponse) {
    core.clock.observe_server_time(response.server_time);
    let mut pending_update = None;
    let mut rt = core.runtime();
    if let (Some(identity), Some(config)) = (rt.identity.as_mut(), &response.config) {
        pending_update = config.update.clone();
        if identity.config.as_ref() != Some(config) {
            identity.class_name = config.class_name.clone();
            identity.config = Some(config.clone());
            core.identity_store.save(identity);
        }
    }
    drop(rt);
    if let Some(manifest) = pending_update {
        crate::update::schedule(manifest);
    } else {
        crate::update::check_github_release();
    }
    let mut rt = core.runtime();
    if rt.revoked != response.revoked_jtis {
        core.identity_store.save_revoked(&response.revoked_jtis);
        rt.revoked = response.revoked_jtis.clone();
    }
    rt.online = true;
    rt.failures = 0;
}

fn forget_identity(core: &Core) {
    core.identity_store.clear();
    let mut rt = core.runtime();
    rt.identity = None;
    rt.pairing = None;
    rt.online = false;
    rt.revoked.clear();
    rt.unlocked_at = 0;
    rt.unlocked_until = 0;
    rt.dispatch(Event::IdentityRemoved);
}

fn poll_with_wait(core: &Core, wait_ms: u64) -> Result<(), ApiError> {
    let (identity, state, until) = {
        let rt = core.runtime();
        (rt.identity.clone(), rt.state, rt.unlocked_until)
    };
    let identity = identity.ok_or_else(ApiError::missing_identity)?;
    let label = if state == State::Unlocked { "unlocked" } else { "locked" };
    match core.api.poll(&identity, label, until, wait_ms) {
        Ok(response) => {
            absorb(core, &response);
            if let Some(command) = response.command {
                handle_command(core, &Value::Object(command));
            }
            flush_events(core);
            Ok(())
        }
        Err(error) if error.status == 410 && error.code.as_deref() == Some("board_gone") => {
            forget_identity(core);
            Ok(())
        }
        Err(error) => Err(error),
    }
}

pub fn sync_state_now(core: &Core) -> Result<(), ApiError> {
    poll_with_wait(core, 0)
}

pub fn poll_step(core: &Core) -> Result<(), ApiError> {
    let (identity, state) = {
        let rt = core.runtime();
        (rt.identity.clone(), rt.state)
    };
    let identity = identity.ok_or_else(ApiError::missing_identity)?;
    let wait_ms = if long_poll_allowed(state, identity.config.as_ref(), core.clock.now()) { core.api.wait_ms() } else { 0 };
    poll_with_wait(core, wait_ms)
}
