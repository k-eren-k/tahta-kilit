use crate::clock::Clock;
use crate::http::{Request, Transport, TransportError};
use crate::identity::Identity;
use serde::{de::DeserializeOwned, Deserialize, Deserializer};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::fmt;
use std::sync::Arc;
use tahta_common::{sign_request, BoardConfig, KeyPair};

const PAIRING_START: &str = "/v1/pairing/start";
const PAIRING_STATUS: &str = "/v1/pairing/:id/status";
const POLL: &str = "/v1/board/poll";
const COMMAND_ACK: &str = "/v1/board/command-ack";
const EVENTS: &str = "/v1/board/events";

#[derive(Debug, Clone)]
pub struct ApiError {
    pub status: u16,
    pub code: Option<String>,
    pub server_time: Option<i64>,
    path: String,
    reason: &'static str,
}

impl ApiError {
    fn new(path: &str, status: u16, reason: &'static str) -> Self {
        let path = if path.starts_with("/v1/pairing/") && path.ends_with("/status") { PAIRING_STATUS } else { path };
        Self { status, code: None, server_time: None, path: path.to_string(), reason }
    }

    pub(crate) fn missing_identity() -> Self {
        Self::new(POLL, 0, "missing_identity")
    }
}

impl fmt::Display for ApiError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "{} {}", self.path, self.reason)?;
        if self.status != 0 {
            write!(formatter, " HTTP {}", self.status)?;
        }
        if let Some(code @ ("unauthorized" | "bad_signature" | "clock_skew" | "board_gone" | "not_found" | "forbidden" | "startup_failed")) = self.code.as_deref() {
            write!(formatter, " {code}")?;
        }
        Ok(())
    }
}

fn transport_reason(error: TransportError) -> &'static str {
    match error {
        TransportError::Timeout => "timeout",
        TransportError::Dns => "dns",
        TransportError::Connection => "connection",
        TransportError::Tls => "tls",
        TransportError::Proxy => "proxy",
        TransportError::InvalidUrl => "invalid_url",
        TransportError::Protocol => "http_protocol",
        TransportError::Io => "network_io",
    }
}

fn valid_server_time(milliseconds: i64) -> bool {
    (1..=9_007_199_254_740_991).contains(&milliseconds)
}

fn deserialize_server_time<'de, D: Deserializer<'de>>(deserializer: D) -> Result<i64, D::Error> {
    let time = i64::deserialize(deserializer)?;
    if valid_server_time(time) {
        Ok(time)
    } else {
        Err(serde::de::Error::custom("invalid server time"))
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairingStarted {
    pub pairing_id: String,
    pub code: String,
    #[serde(deserialize_with = "deserialize_server_time")]
    pub server_time: i64,
}

#[derive(Deserialize)]
#[serde(tag = "status", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum PairingStatus {
    Pending,
    Expired,
    Approved { board_id: String, class_name: String, config: Option<BoardConfig> },
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PollResponse {
    #[serde(deserialize_with = "deserialize_server_time")]
    pub server_time: i64,
    pub revoked_jtis: HashSet<String>,
    pub config: Option<BoardConfig>,
    pub command: Option<serde_json::Map<String, Value>>,
}

pub struct BoardApi {
    base_url: String,
    transport: Arc<dyn Transport>,
    clock: Clock,
    wait_ms: u64,
}

impl BoardApi {
    pub fn new(base_url: &str, transport: Arc<dyn Transport>, clock: Clock, wait_ms: u64) -> Self {
        Self { base_url: base_url.trim_end_matches('/').to_string(), transport, clock, wait_ms }
    }

    pub fn wait_ms(&self) -> u64 {
        self.wait_ms
    }

    fn headers(&self, method: &str, path: &str, body: &str, identity: Option<&Identity>) -> Result<Vec<(String, String)>, ApiError> {
        let mut headers = vec![("content-type".to_string(), "application/json".to_string())];
        let Some(identity) = identity else {
            return Ok(headers);
        };
        let key = KeyPair::from_private_base64(&identity.private_key).map_err(|_| ApiError::new(path, 0, "signing_key"))?;
        let board_id = identity.board_id.clone().unwrap_or_default();
        let signed = sign_request(method, path, body.as_bytes(), &key, &board_id, self.clock.now());
        headers.push(("x-board-id".into(), signed.board_id));
        headers.push(("x-timestamp".into(), signed.timestamp));
        headers.push(("x-nonce".into(), signed.nonce));
        headers.push(("x-signature".into(), signed.signature));
        Ok(headers)
    }

    fn send<T: DeserializeOwned>(&self, method: &str, path: &str, body: Option<&Value>, identity: Option<&Identity>) -> Result<T, ApiError> {
        let raw = body.map(|value| value.to_string()).unwrap_or_default();
        let request = Request {
            method: method.to_string(),
            url: format!("{}{}", self.base_url, path),
            headers: self.headers(method, path, &raw, identity)?,
            body: raw,
        };
        let response = self.transport.send(&request).map_err(|error| ApiError::new(path, 0, transport_reason(error)))?;
        if !(200..300).contains(&response.status) {
            let mut failure = ApiError::new(path, response.status, "http_error");
            if let Ok(json) = serde_json::from_str::<Value>(&response.body) {
                failure.code = json["error"]["code"].as_str().map(str::to_string);
                failure.server_time = json["error"]["serverTime"].as_i64().filter(|time| valid_server_time(*time));
            }
            return Err(failure);
        }
        let json = serde_json::from_str::<serde_json::Map<String, Value>>(&response.body)
            .map_err(|_| ApiError::new(path, response.status, "invalid_response"))?;
        serde_json::from_value(Value::Object(json)).map_err(|_| ApiError::new(path, response.status, "invalid_response"))
    }

    fn send_signed<T: DeserializeOwned>(&self, method: &str, path: &str, body: &Value, identity: &Identity) -> Result<T, ApiError> {
        match self.send(method, path, Some(body), Some(identity)) {
            Err(error) if error.status == 401 && error.code.as_deref() == Some("clock_skew") && error.server_time.is_some() => {
                self.clock.observe_server_time(error.server_time.unwrap_or_default());
                self.send(method, path, Some(body), Some(identity))
            }
            other => other,
        }
    }

    pub fn pairing_start(&self, public_key: &str, hostname: &str) -> Result<PairingStarted, ApiError> {
        let started: PairingStarted = self.send("POST", PAIRING_START, Some(&json!({ "publicKey": public_key, "hostname": hostname })), None)?;
        if started.pairing_id.is_empty()
            || !started.pairing_id.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
            || started.code.len() != 6 || !started.code.bytes().all(|byte| byte.is_ascii_digit())
        {
            return Err(ApiError::new(PAIRING_START, 0, "invalid_response"));
        }
        Ok(started)
    }

    pub fn pairing_status(&self, pairing_id: &str) -> Result<PairingStatus, ApiError> {
        let status = self.send("GET", &format!("/v1/pairing/{pairing_id}/status"), None, None)?;
        if matches!(&status, PairingStatus::Approved { board_id, .. } if board_id.trim().is_empty()) {
            return Err(ApiError::new(PAIRING_STATUS, 0, "invalid_response"));
        }
        Ok(status)
    }

    pub fn poll(&self, identity: &Identity, state: &str, unlocked_until: i64, wait_ms: u64) -> Result<PollResponse, ApiError> {
        let until = if unlocked_until > 0 && unlocked_until < crate::lock::NEVER_MS { json!(unlocked_until) } else { Value::Null };
        self.send_signed("POST", POLL, &json!({ "state": state, "unlockedUntil": until, "waitMs": wait_ms }), identity)
    }

    pub fn submit_code(&self, identity: &Identity, code: &str) -> Result<Value, ApiError> {
        self.send_signed("POST", "/v1/board/code", &json!({ "code": code }), identity)
    }

    pub fn submit_removal(&self, identity: &Identity, code: &str) -> Result<Value, ApiError> {
        self.send_signed("POST", "/v1/board/removal", &json!({ "code": code }), identity)
    }

    pub fn acknowledge(&self, identity: &Identity, command_id: &str, ok: bool, reason: &str) -> Result<(), ApiError> {
        let body = json!({ "commandId": command_id, "ok": ok, "reason": reason });
        let response: Value = self.send_signed("POST", COMMAND_ACK, &body, identity)?;
        if response["ok"].as_bool() != Some(true) {
            return Err(ApiError::new(COMMAND_ACK, 0, "invalid_response"));
        }
        Ok(())
    }

    pub fn send_events(&self, identity: &Identity, events: &Value) -> Result<(), ApiError> {
        let response: Value = self.send_signed("POST", EVENTS, &json!({ "events": events }), identity)?;
        if response["accepted"].as_u64().is_none() {
            return Err(ApiError::new(EVENTS, 0, "invalid_response"));
        }
        Ok(())
    }
}
