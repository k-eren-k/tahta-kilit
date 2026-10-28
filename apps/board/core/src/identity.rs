use crate::store::{read_json, remove_file, write_json};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::PathBuf;
use tahta_common::{BoardConfig, KeyPair};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Identity {
    pub public_key: String,
    pub private_key: String,
    #[serde(default)]
    pub board_id: Option<String>,
    #[serde(default)]
    pub class_name: String,
    #[serde(default)]
    pub config: Option<BoardConfig>,
}

impl Identity {
    pub fn is_paired(&self) -> bool {
        self.board_id.as_deref().is_some_and(|id| !id.is_empty())
    }
}

pub struct IdentityStore {
    file: PathBuf,
    revocations: PathBuf,
}

impl IdentityStore {
    pub fn new(directory: &std::path::Path) -> Self {
        Self {
            file: directory.join("identity.json"),
            revocations: directory.join("revocations.json"),
        }
    }

    pub fn load(&self) -> Option<Identity> {
        read_json(&self.file)
    }

    pub fn save(&self, identity: &Identity) {
        let _ = write_json(&self.file, identity);
    }

    pub fn create_keys(&self) -> Identity {
        let pair = KeyPair::generate();
        let identity = Identity {
            public_key: pair.public_base64(),
            private_key: pair.private_base64(),
            board_id: None,
            class_name: String::new(),
            config: None,
        };
        self.save(&identity);
        identity
    }

    pub fn clear(&self) {
        remove_file(&self.file);
        remove_file(&self.revocations);
    }

    pub fn load_revoked(&self) -> HashSet<String> {
        read_json::<Vec<String>>(&self.revocations).unwrap_or_default().into_iter().collect()
    }

    pub fn save_revoked(&self, revoked: &HashSet<String>) {
        let list: Vec<&String> = revoked.iter().collect();
        let _ = write_json(&self.revocations, &list);
    }
}
