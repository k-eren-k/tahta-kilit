use crate::command::decide;
use crate::lock::set_notice;
use crate::machine::State;
use crate::runtime::Core;

const DAILY_LENGTH: usize = 4;
const REMOVAL_LENGTH: usize = 8;

fn deny(core: &Core, kind: &'static str) -> bool {
    let mut rt = core.runtime();
    set_notice(&mut rt, &core.clock, kind);
    false
}

fn remove_with_code(core: &Core, identity: &crate::identity::Identity, code: &str) -> bool {
    match core.api.submit_removal(identity, code) {
        Ok(response) if response["command"]["type"].as_str() == Some("uninstall") => {
            if decide(core, &response["command"]).0 {
                (core.on_uninstall)();
                true
            } else {
                deny(core, "code_wrong")
            }
        }
        Err(error) if error.code.as_deref() == Some("code_blocked") => deny(core, "code_blocked"),
        _ => deny(core, "code_wrong"),
    }
}

pub fn submit_code(core: &Core, code: &str) -> bool {
    let (identity, state) = {
        let rt = core.runtime();
        (rt.identity.clone(), rt.state)
    };
    let Some(identity) = identity.filter(|identity| identity.is_paired()) else {
        return false;
    };
    if state == State::Unlocked || state == State::Pairing || state == State::Boot {
        return false;
    }
    if !code.bytes().all(|byte| byte.is_ascii_digit()) || (code.len() != DAILY_LENGTH && code.len() != REMOVAL_LENGTH) {
        return deny(core, "code_wrong");
    }
    if code.len() == REMOVAL_LENGTH {
        return remove_with_code(core, &identity, code);
    }
    match core.api.submit_code(&identity, code) {
        Ok(response) if response["command"]["type"].as_str() == Some("unlock") => {
            if decide(core, &response["command"]).0 {
                true
            } else {
                deny(core, "code_wrong")
            }
        }
        Err(error) if error.code.as_deref() == Some("code_blocked") => deny(core, "code_blocked"),
        _ => deny(core, "code_wrong"),
    }
}
