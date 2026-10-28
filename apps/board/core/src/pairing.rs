use crate::identity::Identity;
use crate::machine::Event;
use crate::runtime::{Core, Pairing};
use tahta_common::BoardConfig;

pub fn pairing_step(core: &Core) -> Result<(), String> {
    let identity = ensure_identity(core);
    if core.runtime().pairing.is_none() {
        let started = core.api.pairing_start(&identity.public_key, &core.hostname).map_err(|error| format!("{error:?}"))?;
        core.clock.observe_server_time(started["serverTime"].as_i64().unwrap_or(0));
        let id = started["pairingId"].as_str().unwrap_or_default().to_string();
        let code = started["code"].as_str().unwrap_or_default().to_string();
        core.runtime().pairing = Some(Pairing { id, code });
    }
    let pairing_id = core.runtime().pairing.as_ref().map(|pairing| pairing.id.clone()).unwrap_or_default();
    let status = core.api.pairing_status(&pairing_id).map_err(|error| format!("{error:?}"))?;
    let mut rt = core.runtime();
    rt.online = true;
    rt.failures = 0;
    match status["status"].as_str() {
        Some("expired") => rt.pairing = None,
        Some("approved") => {
            let config: Option<BoardConfig> = serde_json::from_value(status["config"].clone()).ok();
            let approved = Identity {
                public_key: identity.public_key,
                private_key: identity.private_key,
                board_id: status["boardId"].as_str().map(str::to_string),
                class_name: status["className"].as_str().unwrap_or_default().to_string(),
                config,
            };
            core.identity_store.save(&approved);
            rt.identity = Some(approved);
            rt.pairing = None;
            rt.dispatch(Event::Paired);
        }
        _ => {}
    }
    Ok(())
}

fn ensure_identity(core: &Core) -> Identity {
    let mut rt = core.runtime();
    if rt.identity.is_none() {
        rt.identity = Some(core.identity_store.load().unwrap_or_else(|| core.identity_store.create_keys()));
    }
    rt.identity.clone().expect("kimlik yüklendi")
}
