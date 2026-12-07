use crate::api::{ApiError, PairingStatus};
use crate::identity::Identity;
use crate::machine::Event;
use crate::runtime::{Core, Pairing};

pub fn pairing_step(core: &Core) -> Result<(), ApiError> {
    let identity = ensure_identity(core)?;
    let pairing_id = core.runtime().pairing.as_ref().map(|pairing| pairing.id.clone());
    let pairing_id = match pairing_id {
        Some(id) => id,
        None => {
            let started = match core.api.pairing_start(&identity.public_key, &core.hostname) {
                Err(error) if error.status == 409 && error.code.as_deref() == Some("conflict") => {
                    let status = core.api.pairing_recover(&identity)?;
                    apply_status(core, identity, status)?;
                    core.diagnostics.event("pairing_recovered", serde_json::json!({}));
                    return Ok(());
                }
                result => result?,
            };
            core.clock.observe_server_time(started.server_time);
            core.runtime().pairing = Some(Pairing { id: started.pairing_id.clone(), code: started.code });
            started.pairing_id
        }
    };
    let status = core.api.pairing_status(&pairing_id)?;
    apply_status(core, identity, status)
}

fn apply_status(core: &Core, identity: Identity, status: PairingStatus) -> Result<(), ApiError> {
    let mut rt = core.runtime();
    rt.online = true;
    rt.failures = 0;
    match status {
        PairingStatus::Expired => {
            rt.pairing = None;
            core.diagnostics.event("pairing_renewed", serde_json::json!({}));
        }
        PairingStatus::Approved { board_id, class_name, config } => {
            let approved = Identity {
                public_key: identity.public_key,
                private_key: identity.private_key,
                board_id: Some(board_id),
                class_name,
                config,
            };
            core.identity_store.save(&approved).map_err(|error| ApiError::storage("identity/save", error))?;
            rt.identity = Some(approved);
            rt.pairing = None;
            rt.dispatch(Event::Paired);
        }
        PairingStatus::Pending => {}
    }
    Ok(())
}

fn ensure_identity(core: &Core) -> Result<Identity, ApiError> {
    let mut rt = core.runtime();
    if rt.identity.is_none() {
        let existing = core.identity_store.load().map_err(|error| ApiError::storage("identity/load", error))?;
        rt.identity = Some(match existing {
            Some(identity) => identity,
            None => core.identity_store.create_keys().map_err(|error| ApiError::storage("identity/create", error))?,
        });
    }
    Ok(rt.identity.clone().expect("kimlik yüklendi"))
}
