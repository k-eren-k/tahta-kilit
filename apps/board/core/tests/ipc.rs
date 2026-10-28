#![cfg(unix)]
mod support;
#[path = "support/harness.rs"]
mod harness;

use harness::build_rig;
use serde_json::{json, Value};
use std::io::{BufRead, BufReader};
use std::os::unix::net::UnixStream;
use std::time::Duration;
use support::{admin_client, ApiServer};
use tahta_board_core::ipc;

fn next_view(reader: &mut BufReader<UnixStream>) -> Value {
    let mut line = String::new();
    reader.read_line(&mut line).expect("satır okunamadı");
    serde_json::from_str(&line).expect("geçerli JSON")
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
