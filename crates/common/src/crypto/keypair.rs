use crate::error::CryptoError;
use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use ed25519_dalek::pkcs8::{DecodePrivateKey, DecodePublicKey, EncodePublicKey};
use ed25519_dalek::{Signature, Signer, SigningKey, Verifier, VerifyingKey};
use rand_core::OsRng;

const PKCS8_V1_PREFIX: [u8; 16] = [0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20];

pub struct KeyPair {
    signing: SigningKey,
}

impl KeyPair {
    pub fn generate() -> Self {
        Self {
            signing: SigningKey::generate(&mut OsRng),
        }
    }

    pub fn from_private_base64(encoded: &str) -> Result<Self, CryptoError> {
        let der = STANDARD
            .decode(encoded.trim())
            .map_err(|error| CryptoError(error.to_string()))?;
        let signing = SigningKey::from_pkcs8_der(&der).map_err(|error| CryptoError(error.to_string()))?;
        Ok(Self { signing })
    }

    pub fn private_base64(&self) -> String {
        let mut der = PKCS8_V1_PREFIX.to_vec();
        der.extend_from_slice(&self.signing.to_bytes());
        STANDARD.encode(der)
    }

    pub fn public_base64(&self) -> String {
        let document = self
            .signing
            .verifying_key()
            .to_public_key_der()
            .expect("genel anahtar kodlanamadı");
        STANDARD.encode(document.as_bytes())
    }

    pub fn sign(&self, bytes: &[u8]) -> Vec<u8> {
        self.signing.sign(bytes).to_bytes().to_vec()
    }
}

pub fn verify_signature(public_base64: &str, bytes: &[u8], signature: &[u8]) -> bool {
    let Ok(der) = STANDARD.decode(public_base64.trim()) else {
        return false;
    };
    let Ok(key) = VerifyingKey::from_public_key_der(&der) else {
        return false;
    };
    let Ok(parsed) = Signature::from_slice(signature) else {
        return false;
    };
    key.verify(bytes, &parsed).is_ok()
}
