use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde_json::Value;
use std::collections::HashSet;
use tahta_common::token::{encode_token, evaluate, verify_token, Context, Payload, Verdict};
use tahta_common::{sha256_hex, signing_string, verify_signature, KeyPair, SigningKeyInfo};

fn vectors() -> Value {
    serde_json::from_str(include_str!("vectors.json")).expect("vectors.json okunamadı")
}

fn text(value: &Value, path: &[&str]) -> String {
    let mut current = value;
    for step in path {
        current = &current[*step];
    }
    current.as_str().expect("metin bekleniyordu").to_string()
}

fn school_keys(vectors: &Value) -> Vec<SigningKeyInfo> {
    vec![SigningKeyInfo { skid: "sk1".into(), public_key: text(vectors, &["school", "publicKey"]) }]
}

fn context<'a>(keys: &'a [SigningKeyInfo], revoked: &'a HashSet<String>, types: &'a [&'a str], now: i64) -> Context<'a> {
    Context { allowed_types: types, public_keys: keys, now_seconds: now, board_id: "board-1", serial_hash: None, revoked, clock_trusted: true }
}

#[test]
fn node_tokens_verify_in_rust() {
    let vectors = vectors();
    let keys = school_keys(&vectors);
    let payload = verify_token(&text(&vectors, &["unlock", "token"]), &keys).expect("geçerli token");
    assert_eq!(payload.typ, "unlock");
    assert_eq!(payload.bid.as_deref(), Some("board-1"));
    assert_eq!(payload.dur, Some(45));
}

#[test]
fn key_encodings_round_trip_with_node_keys() {
    let vectors = vectors();
    let pair = KeyPair::from_private_base64(&text(&vectors, &["school", "privateKey"])).expect("özel anahtar");
    assert_eq!(pair.public_base64(), text(&vectors, &["school", "publicKey"]));
    assert_eq!(pair.private_base64(), text(&vectors, &["school", "privateKey"]));
}

#[test]
fn rust_reencoding_matches_node_bytes() {
    let vectors = vectors();
    let pair = KeyPair::from_private_base64(&text(&vectors, &["school", "privateKey"])).expect("özel anahtar");
    let payload: Payload = serde_json::from_value(vectors["unlock"]["payload"].clone()).expect("payload");
    assert_eq!(encode_token(&payload, &pair), text(&vectors, &["unlock", "token"]));
}

#[test]
fn request_signature_matches_node() {
    let vectors = vectors();
    let request = &vectors["request"];
    let body = text(request, &["body"]);
    let built = signing_string("post", &text(request, &["path"]), &text(request, &["timestamp"]), &text(request, &["nonce"]), body.as_bytes());
    assert_eq!(built, text(request, &["signingString"]));
    let signature = URL_SAFE_NO_PAD.decode(text(request, &["signature"])).expect("imza");
    assert!(verify_signature(&text(&vectors, &["board", "publicKey"]), built.as_bytes(), &signature));
    let pair = KeyPair::from_private_base64(&text(&vectors, &["board", "privateKey"])).expect("özel anahtar");
    assert_eq!(URL_SAFE_NO_PAD.encode(pair.sign(built.as_bytes())), text(request, &["signature"]));
}

#[test]
fn sha256_matches_node() {
    let vectors = vectors();
    assert_eq!(sha256_hex(text(&vectors, &["sha256", "input"]).as_bytes()), text(&vectors, &["sha256", "hex"]));
}

#[test]
fn evaluate_accepts_and_rejects_like_node() {
    let vectors = vectors();
    let keys = school_keys(&vectors);
    let token = text(&vectors, &["unlock", "token"]);
    let revoked = HashSet::new();
    let types = ["unlock"];
    assert!(matches!(evaluate(&token, &context(&keys, &revoked, &types, 1050)), Verdict::Accepted(_)));
    let expired = evaluate(&token, &context(&keys, &revoked, &types, 1120));
    assert!(matches!(expired, Verdict::Rejected { reason: "expired", .. }));
    let wrong_type = evaluate(&token, &context(&keys, &revoked, &["lock"], 1050));
    assert!(matches!(wrong_type, Verdict::Rejected { reason: "wrong_type", .. }));
    let mut other_board = context(&keys, &revoked, &types, 1050);
    other_board.board_id = "board-2";
    assert!(matches!(evaluate(&token, &other_board), Verdict::Rejected { reason: "wrong_board", .. }));
    let mut distrusted = context(&keys, &revoked, &types, 1050);
    distrusted.clock_trusted = false;
    assert!(matches!(evaluate(&token, &distrusted), Verdict::Rejected { reason: "clock_untrusted", .. }));
    let banned: HashSet<String> = ["jti-unlock-1".to_string()].into();
    assert!(matches!(evaluate(&token, &context(&keys, &banned, &types, 1050)), Verdict::Rejected { reason: "revoked", .. }));
}

#[test]
fn usb_tokens_bind_to_the_serial_number() {
    let vectors = vectors();
    let keys = school_keys(&vectors);
    let token = text(&vectors, &["usb", "token"]);
    let revoked = HashSet::new();
    let serial_hash = sha256_hex(text(&vectors, &["usb", "serial"]).as_bytes());
    let types = ["usb"];
    let mut good = context(&keys, &revoked, &types, 2000);
    good.serial_hash = Some(&serial_hash);
    assert!(matches!(evaluate(&token, &good), Verdict::Accepted(_)));
    let other = sha256_hex(b"BASKA");
    let mut copied = context(&keys, &revoked, &types, 2000);
    copied.serial_hash = Some(&other);
    assert!(matches!(evaluate(&token, &copied), Verdict::Rejected { reason: "serial_mismatch", .. }));
    let early = context(&keys, &revoked, &types, 999);
    assert!(matches!(evaluate(&token, &early), Verdict::Rejected { .. }));
}

#[test]
fn tampered_and_malformed_tokens_are_rejected() {
    let vectors = vectors();
    let keys = school_keys(&vectors);
    let token = text(&vectors, &["unlock", "token"]);
    let (body, signature) = token.split_once('.').expect("iki parça");
    let mut raw = URL_SAFE_NO_PAD.decode(body).expect("gövde");
    let position = raw.len() - 3;
    raw[position] ^= 1;
    let forged = format!("{}.{}", URL_SAFE_NO_PAD.encode(raw), signature);
    assert!(verify_token(&forged, &keys).is_err());
    assert!(verify_token("abc", &keys).is_err());
    assert!(verify_token("a.b.c", &keys).is_err());
    assert!(verify_token("", &keys).is_err());
    assert!(verify_token(&token, &[]).is_err());
}
