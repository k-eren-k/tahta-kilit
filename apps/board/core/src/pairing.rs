use crate::api::{ApiError, PairingStatus};
use crate::identity::Identity;
use crate::machine::Event;
use crate::runtime::{Core, Pairing};

pub fn pairing_step(core: &Core) -> Result<(), ApiError> {
    let identity = ensure_identity(core);
    let pairing_id = core.runtime().pairing.as_ref().map(|pairing| pairing.id.clone());
    let pairing_id = match pairing_id {
        Some(id) => id,
        None => {
            let started = core.api.pairing_start(&identity.public_key, &core.hostname)?;
            core.clock.observe_server_time(started.server_time);
            core.runtime().pairing = Some(Pairing { id: started.pairing_id.clone(), code: started.code });
            started.pairing_id
        }
    };
    let status = core.api.pairing_status(&pairing_id)?;
    let mut rt = core.runtime();
    rt.online = true;
    rt.failures = 0;
    match status {
        PairingStatus::Expired => rt.pairing = None,
        PairingStatus::Approved { board_id, class_name, config } => {
            let approved = Identity {
                public_key: identity.public_key,
                private_key: identity.private_key,
                board_id: Some(board_id),
                class_name,
                config,
            };
            core.identity_store.save(&approved);
            rt.identity = Some(approved);
            rt.pairing = None;
            rt.dispatch(Event::Paired);
        }
        PairingStatus::Pending => {}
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
