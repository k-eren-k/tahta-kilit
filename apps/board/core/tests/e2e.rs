mod support;
#[path = "support/harness.rs"]
mod harness;

use harness::{build_rig, Fault, Rig};
use serde_json::{json, Value};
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

fn teacher_command(world: &World, action: &str, body: Value) -> String {
    let path = format!("/v1/teacher/boards/{}/{}", world.board_id, action);
    let (status, response) = world.teacher.post(&path, body);
    assert_eq!(status, 200, "{response}");
    world.rig.daemon.network_step();
    response["commandId"].as_str().expect("komut kimliği").to_string()
}

fn command_status(world: &World, command_id: &str) -> Value {
    let path = format!("/v1/admin/boards/{}/commands/{command_id}", world.board_id);
    let (status, response) = world.admin.get(&path);
    assert_eq!(status, 200, "{response}");
    response
}

fn count_audit(world: &World, action: &str) -> usize {
    let (status, response) = world.admin.get("/v1/admin/logs");
    assert_eq!(status, 200, "{response}");
    response["logs"].as_array().unwrap().iter()
        .filter(|entry| entry["boardId"] == world.board_id && entry["action"] == action)
        .count()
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
    assert!(world.rig.daemon.view().unlocked_until.is_none());
    teacher_command(&world, "lock", json!({}));
    assert_eq!(world.rig.daemon.state(), State::Locked);
}

#[test]
fn reconnects_and_receives_pending_command_after_network_failure() {
    let world = pair_board();
    world.rig.reachable.store(false, Ordering::SeqCst);
    teacher_command(&world, "unlock", json!({}));
    assert!(!world.rig.daemon.view().online);
    assert_eq!(world.rig.daemon.state(), State::Locked);

    world.rig.reachable.store(true, Ordering::SeqCst);
    world.rig.daemon.network_step();
    assert!(world.rig.daemon.view().online);
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
    #[cfg(windows)]
    {
        let log = std::fs::read_to_string(world._directory.path().join("connection.log")).unwrap();
        assert!(log.contains("/v1/board/poll connection"));
        assert!(log.contains("Tahta API bağlantısı yeniden kuruldu"));
    }
}

#[test]
fn unacknowledged_unlock_is_confirmed_after_restart_without_reopening() {
    let world = pair_board();
    *world.rig.fault.lock().unwrap() = Some(Fault::BlockRequest("/v1/board/command-ack"));
    let unlock = teacher_command(&world, "unlock", json!({}));
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
    assert_eq!(command_status(&world, &unlock)["status"], "offered");

    let restarted = build_rig(&world._server.url, world._directory.path());
    restarted.daemon.boot_step();
    assert_eq!(restarted.daemon.state(), State::Locked);
    restarted.daemon.network_step();
    assert_eq!(command_status(&world, &unlock)["status"], "applied");
    assert_eq!(restarted.daemon.state(), State::Locked);
    assert_eq!(world.admin.get("/v1/admin/boards").1["boards"][0]["status"], "locked");
    assert_eq!(count_audit(&world, "command_unlock_applied"), 1);
}

#[test]
fn latest_lock_wins_when_commands_are_queued_offline() {
    let world = pair_board();
    world.rig.reachable.store(false, Ordering::SeqCst);
    let unlock = teacher_command(&world, "unlock", json!({}));
    let lock = teacher_command(&world, "lock", json!({}));

    world.rig.reachable.store(true, Ordering::SeqCst);
    world.rig.daemon.network_step();
    assert!(world.rig.daemon.view().online);
    assert_eq!(world.rig.daemon.state(), State::Locked);
    assert_eq!(command_status(&world, &unlock)["status"], "superseded");
    assert_eq!(command_status(&world, &lock)["status"], "applied");
    assert_eq!(count_audit(&world, "command_unlock_applied"), 0);
}

#[test]
fn unlock_stays_open_and_distrusted_clock_locks() {
    let world = pair_board();
    teacher_command(&world, "unlock", json!({}));
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
    world.rig.skew_ms.store(3_600_000, Ordering::SeqCst);
    world.rig.daemon.local_step();
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
    world.rig.skew_ms.store(0, Ordering::SeqCst);
    world.rig.skew_ms.store(-3_600_000, Ordering::SeqCst);
    world.rig.daemon.local_step();
    assert_eq!(world.rig.daemon.state(), State::Locked);
}

#[test]
fn usb_key_unlocks_on_any_drive_holding_the_file() {
    let world = pair_board();
    let (token, _) = issue_usb(&world, "SER-123");
    world.rig.usb.insert("OTHER-999", "/mnt/copy", Some(&token));
    world.rig.daemon.local_step();
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
}

#[test]
fn usb_is_not_scanned_while_board_is_unlocked() {
    let world = pair_board();
    teacher_command(&world, "unlock", json!({}));
    world.rig.daemon.local_step();
    assert_eq!(world.rig.usb.list_calls.load(Ordering::SeqCst), 0);

    teacher_command(&world, "lock", json!({}));
    world.rig.daemon.local_step();
    assert_eq!(world.rig.usb.list_calls.load(Ordering::SeqCst), 1);
}

#[test]
fn existing_usb_key_unlocks_a_board_paired_later() {
    let world = pair_board();
    let (token, _) = issue_usb(&world, "SER-123");
    let directory = tempfile::tempdir().expect("geçici klasör");
    let later_board = build_rig(&world._server.url, directory.path());
    later_board.daemon.boot_step();
    later_board.daemon.network_step();
    let code = later_board.daemon.view().code.expect("eşleşme kodu");
    assert_eq!(world.admin.post("/v1/admin/boards/pair", json!({ "code": code, "className": "6-A" })).0, 200);
    later_board.daemon.network_step();
    later_board.daemon.network_step();
    later_board.usb.insert("OTHER-999", "/mnt/copy", Some(&token));
    later_board.daemon.local_step();
    assert_eq!(later_board.daemon.state(), State::Unlocked);
}

#[test]
fn retries_usb_when_key_file_is_not_ready_on_first_scan() {
    let world = pair_board();
    let (token, _) = issue_usb(&world, "SER-123");
    world.rig.usb.insert("OTHER-999", "/mnt/copy", None);
    world.rig.daemon.local_step();
    world.rig.usb.files.lock().unwrap().insert("/mnt/copy".into(), token);
    world.rig.daemon.local_step();
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
}

#[test]
fn unreadable_usb_key_is_denied() {
    let world = pair_board();
    world.rig.usb.insert("OTHER-999", "/mnt/copy", Some("bozuk"));
    world.rig.daemon.local_step();
    assert_eq!(world.rig.daemon.state(), State::Locked);
    assert_eq!(world.rig.daemon.view().notice.as_deref(), Some("usb_denied"));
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
fn revoked_usb_key_stays_blocked_after_an_offline_restart() {
    let world = pair_board();
    let (token, jti) = issue_usb(&world, "SER-777");
    assert_eq!(world.admin.post(&format!("/v1/admin/usb-keys/{jti}/revoke"), json!({})).0, 200);
    world.rig.daemon.network_step();

    let restarted = build_rig(&world._server.url, world._directory.path());
    restarted.reachable.store(false, Ordering::SeqCst);
    restarted.daemon.boot_step();
    restarted.usb.insert("SER-777", "/mnt/revoked", Some(&token));
    restarted.daemon.local_step();
    assert_eq!(restarted.daemon.state(), State::Locked);
    assert_eq!(restarted.daemon.view().notice.as_deref(), Some("usb_denied"));
    assert!(!restarted.daemon.view().online);
}

#[test]
fn offline_usb_event_survives_restart_and_lost_reply_without_duplicate_audit() {
    let world = pair_board();
    let (token, _) = issue_usb(&world, "SER-123");
    world.rig.reachable.store(false, Ordering::SeqCst);
    world.rig.daemon.network_step();
    world.rig.usb.insert("SER-123", "/mnt/offline", Some(&token));
    world.rig.daemon.local_step();
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
    assert!(!world.rig.daemon.view().online);
    assert_eq!(count_audit(&world, "usb_unlock"), 0);

    let queue = world._directory.path().join("event-queue.json");
    let pending = std::fs::read(&queue).unwrap();
    let restarted = build_rig(&world._server.url, world._directory.path());
    *restarted.fault.lock().unwrap() = Some(Fault::DropReply("/v1/board/events"));
    restarted.daemon.boot_step();
    restarted.daemon.network_step();
    assert_eq!(count_audit(&world, "usb_unlock"), 1);
    assert_eq!(std::fs::read(&queue).unwrap(), pending);

    *restarted.fault.lock().unwrap() = None;
    restarted.daemon.network_step();
    assert_eq!(count_audit(&world, "usb_unlock"), 1);
    assert_eq!(serde_json::from_slice::<Value>(&std::fs::read(&queue).unwrap()).unwrap(), json!([]));
}

#[test]
fn removing_the_board_server_side_returns_it_to_pairing() {
    let world = pair_board();
    let path = format!("/v1/admin/boards/{}", world.board_id);
    assert_eq!(world.admin.call("DELETE", &path, None).0, 200);
    world.rig.daemon.network_step();
    assert_eq!(world.rig.daemon.state(), State::Pairing);
}

#[test]
fn daily_code_unlocks_and_wrong_code_is_denied() {
    let world = pair_board();
    let code = world.teacher.get("/v1/teacher/daily-code").1["code"].as_str().expect("kod").to_string();
    let wrong = if code == "0000" { "1111" } else { "0000" };
    assert!(!world.rig.daemon.submit_code(wrong));
    assert_eq!(world.rig.daemon.state(), State::Locked);
    assert_eq!(world.rig.daemon.view().notice.as_deref(), Some("code_wrong"));
    assert!(world.rig.daemon.submit_code(&code));
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
}

#[test]
fn offline_daily_code_reports_connection_error_and_recovers() {
    let world = pair_board();
    let code = world.teacher.get("/v1/teacher/daily-code").1["code"].as_str().unwrap().to_string();
    world.rig.reachable.store(false, Ordering::SeqCst);
    assert!(!world.rig.daemon.submit_code(&code));
    assert_eq!(world.rig.daemon.state(), State::Locked);
    assert_eq!(world.rig.daemon.view().notice.as_deref(), Some("code_connection_error"));

    world.rig.reachable.store(true, Ordering::SeqCst);
    assert!(world.rig.daemon.submit_code(&code));
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
}

#[test]
fn uninstall_command_runs_the_hook_after_acknowledging() {
    let world = pair_board();
    let code = world.admin.get("/v1/admin/removal-code").1["code"].as_str().expect("kod").to_string();
    let path = format!("/v1/admin/boards/{}/uninstall", world.board_id);
    assert_eq!(world.admin.post(&path, json!({ "code": "00000000" })).0, 403);
    assert_eq!(world.admin.post(&path, json!({ "code": code })).0, 200);
    world.rig.daemon.network_step();
    assert!(world.rig.uninstalled.load(Ordering::SeqCst));
    let boards = world.admin.get("/v1/admin/boards").1;
    assert_eq!(boards["boards"].as_array().map(Vec::len), Some(0));
}

#[test]
fn removal_code_typed_on_the_board_runs_the_hook() {
    let world = pair_board();
    let code = world.admin.get("/v1/admin/removal-code").1["code"].as_str().expect("kod").to_string();
    assert!(!world.rig.daemon.submit_code("00000000"));
    assert!(!world.rig.uninstalled.load(Ordering::SeqCst));
    assert!(world.rig.daemon.submit_code(&code));
    assert!(world.rig.uninstalled.load(Ordering::SeqCst));
}

#[test]
fn reboot_or_power_event_locks_unlocked_board_and_syncs_server() {
    let world = pair_board();
    teacher_command(&world, "unlock", json!({}));
    world.rig.daemon.network_step();
    assert_eq!(world.rig.daemon.state(), State::Unlocked);

    world.rig.daemon.notify_power_event();
    world.rig.daemon.local_step();
    assert_eq!(world.rig.daemon.state(), State::Locked);
    world.rig.daemon.network_step();
    let after_power = world.admin.get("/v1/admin/boards").1;
    assert_eq!(after_power["boards"][0]["status"], "locked");

    teacher_command(&world, "unlock", json!({}));
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
    world.rig.daemon.boot_step();
    assert_eq!(world.rig.daemon.state(), State::Locked);
    world.rig.daemon.network_step();
    let after_boot = world.admin.get("/v1/admin/boards").1;
    assert_eq!(after_boot["boards"][0]["status"], "locked");

    teacher_command(&world, "unlock", json!({}));
    assert_eq!(world.rig.daemon.state(), State::Unlocked);
    world.rig.daemon.lock();
    assert_eq!(world.rig.daemon.state(), State::Locked);
    let after_lock = world.admin.get("/v1/admin/boards").1;
    assert_eq!(after_lock["boards"][0]["status"], "locked");
}
