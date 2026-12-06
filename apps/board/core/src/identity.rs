use crate::store::{read_json_checked, write_json};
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

    pub fn load(&self) -> std::io::Result<Option<Identity>> {
        let identity: Option<Identity> = read_json_checked(&self.file)?;
        if let Some(ref value) = identity {
            let key = KeyPair::from_private_base64(&value.private_key)
                .map_err(|_| std::io::Error::new(std::io::ErrorKind::InvalidData, "identity key invalid"))?;
            if key.public_base64() != value.public_key {
                return Err(std::io::Error::new(std::io::ErrorKind::InvalidData, "identity key mismatch"));
            }
        }
        Ok(identity)
    }

    pub fn save(&self, identity: &Identity) -> std::io::Result<()> {
        write_json(&self.file, identity)
    }

    pub fn create_keys(&self) -> std::io::Result<Identity> {
        let pair = KeyPair::generate();
        let identity = Identity {
            public_key: pair.public_base64(),
            private_key: pair.private_base64(),
            board_id: None,
            class_name: String::new(),
            config: None,
        };
        self.save(&identity)?;
        Ok(identity)
    }

    pub fn clear(&self) -> std::io::Result<()> {
        for file in [&self.revocations, &self.file] {
            if let Err(error) = std::fs::remove_file(file) {
                if error.kind() != std::io::ErrorKind::NotFound { return Err(error); }
            }
        }
        Ok(())
    }

    pub fn load_revoked(&self) -> std::io::Result<HashSet<String>> {
        Ok(read_json_checked::<Vec<String>>(&self.revocations)?.unwrap_or_default().into_iter().collect())
    }

    pub fn save_revoked(&self, revoked: &HashSet<String>) -> std::io::Result<()> {
        let list: Vec<&String> = revoked.iter().collect();
        write_json(&self.revocations, &list)
    }
}
