use crate::crypto::{sha256_hex, KeyPair};
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use rand_core::{OsRng, RngCore};

const NONCE_BYTES: usize = 12;

#[derive(Debug, Clone)]
pub struct SignedHeaders {
    pub board_id: String,
    pub timestamp: String,
    pub nonce: String,
    pub signature: String,
}

pub fn signing_string(method: &str, path: &str, timestamp: &str, nonce: &str, body: &[u8]) -> String {
    [
        method.to_uppercase().as_str(),
        path,
        timestamp,
        nonce,
        sha256_hex(body).as_str(),
    ]
    .join("\n")
}

pub fn sign_request(method: &str, path: &str, body: &[u8], key: &KeyPair, board_id: &str, now_ms: i64) -> SignedHeaders {
    let timestamp = (now_ms / 1000).to_string();
    let mut random = [0u8; NONCE_BYTES];
    OsRng.fill_bytes(&mut random);
    let nonce = URL_SAFE_NO_PAD.encode(random);
    let message = signing_string(method, path, &timestamp, &nonce, body);
    SignedHeaders {
        board_id: board_id.to_string(),
        timestamp,
        nonce,
        signature: URL_SAFE_NO_PAD.encode(key.sign(message.as_bytes())),
    }
}
