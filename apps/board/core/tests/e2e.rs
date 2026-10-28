mod support;
#[path = "support/harness.rs"]
mod harness;

use harness::{build_rig, Rig};
use serde_json::json;
use std::sync::atomic::Ordering;
use support::{admin_client, teacher_client, ApiServer, Client};
use tahta_board_core::State;

struct World {
    _server: ApiServer,
    _directory: tempfile::TempDir,
    admin: Client,
    teacher: Client,
    teacher_id: String,
    board_id: String,
    rig: Rig,
}

fn pair_board() -> World {
    let server = ApiServer::start();
    let directory = tempfile::tempdir().expect("geçici klasör");
    let rig = build_rig(&server.url, directory.path());
    let admin = admin_client(&server.url);
    let (teacher, teacher_id) = teacher_client(&admin, &server.url);
    rig.daemon.boot_step();
    rig.daemon.network_step();
    assert_eq!(rig.daemon.state(), State::Pairing);
    let code = rig.daemon.view().code.expect("eşleşme kodu");
    assert_eq!(code.len(), 6);
    let (status, paired) = admin.post("/v1/admin/boards/pair", json!({ "code": code, "className": "5-B" }));
    assert_eq!(status, 200);
    rig.daemon.network_step();
    assert_eq!(rig.daemon.state(), State::Locked);
    rig.daemon.network_step();
    assert!(rig.daemon.view().online);
    let board_id = paired["board"]["id"].as_str().expect("tahta kimliği").to_string();
    World { _server: server, _directory: directory, admin, teacher, teacher_id, board_id, rig }
}

fn teacher_command(world: &World, action: &str, body: serde_json::Value) {
    let path = format!("/v1/teacher/boards/{}/{}", world.board_id, action);
    assert_eq!(world.teacher.post(&path, body).0, 200);
    world.rig.daemon.network_step();
}

fn issue_usb(world: &World, serial: &str) -> (String, String) {
    let body = json!({ "teacherId": world.teacher_id, "serialNumber": serial, "validDays": 30, "durationMinutes": 60 });
    let (status, issued) = world.admin.post("/v1/admin/usb-keys/issue", body);
    assert_eq!(status, 200);
    (issued["token"].as_str().unwrap().to_string(), issued["jti"].as_str().unwrap().to_string())
}

#[test]
fn pairing_unlock_and_lock_through_the_phone_path() {
    let world = pair_board();
    assert_eq!(world.rig.daemon.view().class_name, "5-B");
    teacher_command(&world, "unlock", json!({ "minutes": 30 }));
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
    assert!(world.rig.daemon.view().unlocked_until.is_some());
    teacher_command(&world, "lock", json!({}));
    assert_eq!(world.rig.daemon.state(), State::Locked);
}

#[test]
fn unlock_expires_by_itself_and_distrusted_clock_locks() {
    let world = pair_board();
    teacher_command(&world, "unlock", json!({ "minutes": 1 }));
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
    world.rig.skew_ms.store(61_000, Ordering::SeqCst);
    world.rig.daemon.local_step();
    assert_eq!(world.rig.daemon.state(), State::Locked);
    world.rig.skew_ms.store(0, Ordering::SeqCst);
    world.rig.daemon.network_step();
    teacher_command(&world, "unlock", json!({ "minutes": 30 }));
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
    world.rig.skew_ms.store(-3_600_000, Ordering::SeqCst);
    world.rig.daemon.local_step();
    assert_eq!(world.rig.daemon.state(), State::Locked);
}

#[test]
fn usb_key_unlocks_only_on_the_matching_drive() {
    let world = pair_board();
    let (token, _) = issue_usb(&world, "SER-123");
    world.rig.usb.insert("OTHER-999", "/mnt/copy", Some(&token));
    world.rig.daemon.local_step();
    assert_eq!(world.rig.daemon.state(), State::Locked);
    assert_eq!(world.rig.daemon.view().notice.as_deref(), Some("usb_denied"));
    world.rig.usb.eject_all();
    world.rig.daemon.local_step();
    world.rig.usb.insert("ser-123", "/mnt/real", Some(&token));
    world.rig.daemon.local_step();
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
}

#[test]
fn revoked_usb_key_is_refused_after_the_next_poll() {
    let world = pair_board();
    let (token, jti) = issue_usb(&world, "SER-777");
    assert_eq!(world.admin.post(&format!("/v1/admin/usb-keys/{jti}/revoke"), json!({})).0, 200);
    world.rig.daemon.network_step();
    world.rig.usb.insert("SER-777", "/mnt/real", Some(&token));
    world.rig.daemon.local_step();
    assert_eq!(world.rig.daemon.state(), State::Locked);
}

#[test]
fn removing_the_board_server_side_returns_it_to_pairing() {
    let world = pair_board();
    let path = format!("/v1/admin/boards/{}", world.board_id);
    assert_eq!(world.admin.call("DELETE", &path, None).0, 200);
    world.rig.daemon.network_step();
    assert_eq!(world.rig.daemon.state(), State::Pairing);
}
