use crate::config::SigningKeyInfo;
use crate::crypto::{verify_signature, KeyPair};
use crate::error::TokenError;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Payload {
    #[serde(default)]
    pub v: u32,
    #[serde(default)]
    pub typ: String,
    #[serde(default)]
    pub jti: String,
    #[serde(default)]
    pub skid: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sub: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub src: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ser: Option<String>,
    #[serde(default)]
    pub iat: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub nbf: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub exp: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dur: Option<i64>,
}

pub struct Context<'a> {
    pub allowed_types: &'a [&'a str],
    pub public_keys: &'a [SigningKeyInfo],
    pub now_seconds: i64,
    pub board_id: &'a str,
    pub serial_hash: Option<&'a str>,
    pub revoked: &'a HashSet<String>,
    pub clock_trusted: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Verdict {
    Accepted(Payload),
    Rejected { reason: &'static str, payload: Option<Payload> },
}

pub fn encode_token(payload: &Payload, key: &KeyPair) -> String {
    let raw = serde_json::to_vec(payload).expect("token gövdesi kodlanamadı");
    format!("{}.{}", URL_SAFE_NO_PAD.encode(&raw), URL_SAFE_NO_PAD.encode(key.sign(&raw)))
}

pub fn verify_token(token: &str, keys: &[SigningKeyInfo]) -> Result<Payload, TokenError> {
    let parts: Vec<&str> = token.trim().split('.').collect();
    if parts.len() != 2 || parts[0].is_empty() || parts[1].is_empty() {
        return Err(TokenError::Malformed);
    }
    let raw = URL_SAFE_NO_PAD.decode(parts[0]).map_err(|_| TokenError::Malformed)?;
    let payload: Payload = serde_json::from_slice(&raw).map_err(|_| TokenError::Malformed)?;
    let key = keys.iter().find(|candidate| candidate.skid == payload.skid).ok_or(TokenError::UnknownKey)?;
    let signature = URL_SAFE_NO_PAD.decode(parts[1]).map_err(|_| TokenError::BadSignature)?;
    if !verify_signature(&key.public_key, &raw, &signature) {
        return Err(TokenError::BadSignature);
    }
    Ok(payload)
}

fn time_window_problem(payload: &Payload, now_seconds: i64) -> Option<&'static str> {
    if payload.v != 1 {
        return Some("bad_version");
    }
    match payload.exp {
        Some(exp) if now_seconds >= exp => return Some("expired"),
        None if payload.typ != "usb" => return Some("missing_exp"),
        _ => {}
    }
    match payload.nbf {
        Some(not_before) if now_seconds < not_before => Some("not_yet_valid"),
        _ => None,
    }
}

fn binding_problem(payload: &Payload, context: &Context) -> Option<&'static str> {
    if !context.allowed_types.contains(&payload.typ.as_str()) {
        return Some("wrong_type");
    }
    if payload.typ == "usb" {
        let matches = matches!((context.serial_hash, payload.ser.as_deref()), (Some(expected), Some(actual)) if expected == actual);
        if !matches {
            return Some("serial_mismatch");
        }
    } else if payload.bid.as_deref() != Some(context.board_id) {
        return Some("wrong_board");
    }
    if context.revoked.contains(&payload.jti) {
        return Some("revoked");
    }
    None
}

pub fn evaluate(token: &str, context: &Context) -> Verdict {
    if !context.clock_trusted {
        return Verdict::Rejected { reason: "clock_untrusted", payload: None };
    }
    let payload = match verify_token(token, context.public_keys) {
        Ok(payload) => payload,
        Err(error) => return Verdict::Rejected { reason: error.reason(), payload: None },
    };
    match time_window_problem(&payload, context.now_seconds).or_else(|| binding_problem(&payload, context)) {
        Some(reason) => Verdict::Rejected { reason, payload: Some(payload) },
        None => Verdict::Accepted(payload),
    }
}
