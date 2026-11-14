use crate::clock::Clock;
use crate::http::{Request, Transport};
use crate::identity::Identity;
use serde_json::{json, Value};
use std::sync::Arc;
use tahta_common::{sign_request, KeyPair};

#[derive(Debug, Clone)]
pub struct ApiError {
    pub status: u16,
    pub code: Option<String>,
    pub server_time: Option<i64>,
}

impl ApiError {
    fn network(reason: String) -> Self {
        Self { status: 0, code: Some(reason), server_time: None }
    }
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
        let key = KeyPair::from_private_base64(&identity.private_key).map_err(|error| ApiError::network(error.to_string()))?;
        let board_id = identity.board_id.clone().unwrap_or_default();
        let signed = sign_request(method, path, body.as_bytes(), &key, &board_id, self.clock.now());
        headers.push(("x-board-id".into(), signed.board_id));
        headers.push(("x-timestamp".into(), signed.timestamp));
        headers.push(("x-nonce".into(), signed.nonce));
        headers.push(("x-signature".into(), signed.signature));
        Ok(headers)
    }

    fn send(&self, method: &str, path: &str, body: Option<&Value>, identity: Option<&Identity>) -> Result<Value, ApiError> {
        let raw = body.map(|value| value.to_string()).unwrap_or_default();
        let request = Request {
            method: method.to_string(),
            url: format!("{}{}", self.base_url, path),
            headers: self.headers(method, path, &raw, identity)?,
            body: raw,
        };
        let response = self.transport.send(&request).map_err(ApiError::network)?;
        let json: Value = serde_json::from_str(&response.body).unwrap_or(Value::Null);
        if (200..300).contains(&response.status) {
            return Ok(json);
        }
        Err(ApiError {
            status: response.status,
            code: json["error"]["code"].as_str().map(str::to_string),
            server_time: json["error"]["serverTime"].as_i64(),
        })
    }

    fn send_signed(&self, method: &str, path: &str, body: &Value, identity: &Identity) -> Result<Value, ApiError> {
        match self.send(method, path, Some(body), Some(identity)) {
            Err(error) if error.code.as_deref() == Some("clock_skew") && error.server_time.is_some() => {
                self.clock.observe_server_time(error.server_time.unwrap_or_default());
                self.send(method, path, Some(body), Some(identity))
            }
            other => other,
        }
    }

    pub fn pairing_start(&self, public_key: &str, hostname: &str) -> Result<Value, ApiError> {
        self.send("POST", "/v1/pairing/start", Some(&json!({ "publicKey": public_key, "hostname": hostname })), None)
    }

    pub fn pairing_status(&self, pairing_id: &str) -> Result<Value, ApiError> {
        self.send("GET", &format!("/v1/pairing/{pairing_id}/status"), None, None)
    }

    pub fn poll(&self, identity: &Identity, state: &str, unlocked_until: i64, wait_ms: u64) -> Result<Value, ApiError> {
        let until = if unlocked_until > 0 && unlocked_until < crate::lock::NEVER_MS { json!(unlocked_until) } else { Value::Null };
        self.send_signed("POST", "/v1/board/poll", &json!({ "state": state, "unlockedUntil": until, "waitMs": wait_ms }), identity)
    }

    pub fn submit_code(&self, identity: &Identity, code: &str) -> Result<Value, ApiError> {
        self.send_signed("POST", "/v1/board/code", &json!({ "code": code }), identity)
    }

    pub fn submit_removal(&self, identity: &Identity, code: &str) -> Result<Value, ApiError> {
        self.send_signed("POST", "/v1/board/removal", &json!({ "code": code }), identity)
    }

    pub fn acknowledge(&self, identity: &Identity, command_id: &str, ok: bool, reason: &str) -> Result<Value, ApiError> {
        let body = json!({ "commandId": command_id, "ok": ok, "reason": reason });
        self.send_signed("POST", "/v1/board/command-ack", &body, identity)
    }

    pub fn send_events(&self, identity: &Identity, events: &Value) -> Result<Value, ApiError> {
        self.send_signed("POST", "/v1/board/events", &json!({ "events": events }), identity)
    }
}
