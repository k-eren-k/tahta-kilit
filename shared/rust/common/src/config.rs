use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SigningKeyInfo {
    pub skid: String,
    #[serde(rename = "publicKey")]
    pub public_key: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SchoolHours {
    pub start: String,
    pub end: String,
    pub days: Vec<u8>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateManifest {
    pub version: String,
    #[serde(default)]
    pub windows_url: Option<String>,
    #[serde(default)]
    pub linux_url: Option<String>,
    #[serde(default)]
    pub sha256_windows: Option<String>,
    #[serde(default)]
    pub sha256_linux: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BoardConfig {
    #[serde(default)]
    pub class_name: String,
    pub school_hours: SchoolHours,
    #[serde(default)]
    pub auto_lock_at: Option<String>,
    pub signing_keys: Vec<SigningKeyInfo>,
    #[serde(default)]
    pub update: Option<UpdateManifest>,
}
