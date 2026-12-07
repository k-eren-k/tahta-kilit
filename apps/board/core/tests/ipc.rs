#![cfg(unix)]
mod support;
#[path = "support/harness.rs"]
#[allow(dead_code)]
mod harness;

use harness::build_rig;
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixStream;
use std::time::Duration;
use support::{admin_client, teacher_client, ApiServer};
use tahta_board_core::ipc;

fn next_view(reader: &mut BufReader<UnixStream>) -> Value {
    let mut line = String::new();
    reader.read_line(&mut line).expect("satır okunamadı");
    serde_json::from_str(&line).expect("geçerli JSON")
}

fn request_screen(reader: &mut BufReader<UnixStream>, request: Value, screen: &str) {
    writeln!(reader.get_mut(), "{request}").expect("sokete komut yazılamadı");
    for _ in 0..5 {
        let view = next_view(reader);
        if view["screen"] == screen {
            return;
        }
    }
    panic!("Ekran sokette {screen} durumuna geçmedi");
}

#[test]
fn socket_streams_view_changes_to_the_ui() {
    let server = ApiServer::start();
    let directory = tempfile::tempdir().expect("klasör");
    let rig = build_rig(&server.url, directory.path());
    let socket = directory.path().join("ui.sock");
    ipc::serve(rig.daemon.clone(), &socket).expect("soket");
    rig.daemon.boot_step();
    rig.daemon.network_step();
    let stream = UnixStream::connect(&socket).expect("bağlantı");
    stream.set_read_timeout(Some(Duration::from_secs(5))).expect("zaman aşımı");
    let mut reader = BufReader::new(stream);
    let first = next_view(&mut reader);
    assert_eq!(first["screen"], "pairing");
    let code = first["code"].as_str().expect("kod").to_string();
    let admin = admin_client(&server.url);
    assert_eq!(admin.post("/v1/admin/boards/pair", json!({ "code": code, "className": "7-C" })).0, 200);
    rig.daemon.network_step();
    let second = next_view(&mut reader);
    assert_eq!(second["screen"], "locked");
    assert_eq!(second["className"], "7-C");
}

#[test]
fn socket_keeps_the_view_alive_and_accepts_keypad_and_lock_requests() {
    let server = ApiServer::start();
    let directory = tempfile::tempdir().unwrap();
    let rig = build_rig(&server.url, directory.path());
    let admin = admin_client(&server.url);
    let (teacher, _) = teacher_client(&admin, &server.url);
    rig.daemon.boot_step();
    rig.daemon.network_step();
    let code = rig.daemon.view().code.unwrap();
    assert_eq!(admin.post("/v1/admin/boards/pair", json!({ "code": code, "className": "7-C" })).0, 200);
    rig.daemon.network_step();
    rig.daemon.network_step();

    let socket = directory.path().join("ui.sock");
    ipc::serve(rig.daemon.clone(), &socket).unwrap();
    let stream = UnixStream::connect(&socket).unwrap();
    stream.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
    let mut reader = BufReader::new(stream);
    let locked = next_view(&mut reader);
    assert_eq!(locked["screen"], "locked");
    assert_eq!(next_view(&mut reader), locked);

    let code = teacher.get("/v1/teacher/daily-code").1["code"].as_str().unwrap().to_string();
    request_screen(&mut reader, json!({ "code": code }), "unlocked");
    rig.daemon.network_step();
    assert_eq!(admin.get("/v1/admin/boards").1["boards"][0]["status"], "unlocked");
    request_screen(&mut reader, json!({ "lock": true }), "locked");
    rig.daemon.network_step();
    assert_eq!(admin.get("/v1/admin/boards").1["boards"][0]["status"], "locked");
}
