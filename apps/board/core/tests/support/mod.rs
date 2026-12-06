#![allow(dead_code)]
use serde_json::{json, Value};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

pub const ADMIN_PASSWORD: &str = "Sifre-1234";

pub struct ApiServer {
    child: Child,
    pub url: String,
}

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../..")
}

impl ApiServer {
    pub fn start() -> Self {
        let directory = tempfile::tempdir().expect("geçici klasör");
        let ready = directory.path().join("api-port");
        let script = r#"
            import { renameSync, writeFileSync } from 'node:fs';
            import { createApp } from './apps/api/src/app.js';
            const base = new Date(2026, 9, 26, 10, 0, 0).getTime() - Date.now();
            const real = Date.now;
            Date.now = () => real() + base;
            const app = await createApp({ adminPass: process.env.ADMIN_PASS });
            await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
            const ready = process.env.TAHTA_TEST_PORT_FILE;
            writeFileSync(ready + '.tmp', String(app.server.address().port));
            renameSync(ready + '.tmp', ready);
        "#;
        let child = Command::new("node")
            .current_dir(repo_root())
            .args(["--input-type=module", "-e", script])
            .env("TAHTA_TEST_PORT_FILE", &ready)
            .env("ADMIN_PASS", ADMIN_PASSWORD)
            .stdout(Stdio::null())
            .spawn()
            .expect("node başlatılamadı");
        let mut server = Self { child, url: String::new() };
        let deadline = Instant::now() + Duration::from_secs(20);
        loop {
            if let Ok(port) = std::fs::read_to_string(&ready).unwrap_or_default().parse::<u16>() {
                server.url = format!("http://127.0.0.1:{port}");
                return server;
            }
            if let Some(status) = server.child.try_wait().expect("API süreci denetlenemedi") {
                panic!("API başlamadan kapandı: {status}");
            }
            assert!(Instant::now() < deadline, "API zamanında açılmadı");
            std::thread::sleep(Duration::from_millis(25));
        }
    }
}

impl Drop for ApiServer {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

pub struct Client {
    base: String,
    token: Option<String>,
}

impl Client {
    pub fn new(base: &str) -> Self {
        Self { base: base.to_string(), token: None }
    }

    pub fn call(&self, method: &str, path: &str, body: Option<Value>) -> (u16, Value) {
        let mut request = ureq::request(method, &format!("{}{}", self.base, path)).set("content-type", "application/json");
        if let Some(token) = &self.token {
            request = request.set("authorization", &format!("Bearer {token}"));
        }
        let outcome = match body {
            Some(value) => request.send_string(&value.to_string()),
            None => request.call(),
        };
        let response = match outcome {
            Ok(response) | Err(ureq::Error::Status(_, response)) => response,
            Err(error) => panic!("istek başarısız: {error}"),
        };
        let status = response.status();
        let text = response.into_string().unwrap_or_default();
        (status, serde_json::from_str(&text).unwrap_or(Value::Null))
    }

    pub fn post(&self, path: &str, body: Value) -> (u16, Value) {
        self.call("POST", path, Some(body))
    }

    pub fn get(&self, path: &str) -> (u16, Value) {
        self.call("GET", path, None)
    }

    pub fn login(&mut self, role: &str, username: &str, password: &str) {
        let (status, json) = self.post("/v1/auth/login", json!({ "role": role, "username": username, "password": password }));
        assert_eq!(status, 200, "giriş başarısız: {json}");
        self.token = json["accessToken"].as_str().map(str::to_string);
    }
}

pub fn admin_client(url: &str) -> Client {
    let mut client = Client::new(url);
    client.login("admin", "mudur", ADMIN_PASSWORD);
    client
}

pub fn teacher_client(admin: &Client, url: &str) -> (Client, String) {
    let (_, created) = admin.post("/v1/admin/teachers", json!({ "fullName": "Ayşe Öğretmen", "username": "ogretmen1" }));
    let temporary = created["temporaryPassword"].as_str().expect("geçici parola").to_string();
    let mut teacher = Client::new(url);
    teacher.login("teacher", "ogretmen1", &temporary);
    let (status, _) = teacher.post("/v1/auth/change-password", json!({ "currentPassword": temporary, "newPassword": "Yeni-Parola-1" }));
    assert_eq!(status, 200);
    (teacher, created["teacher"]["id"].as_str().expect("öğretmen kimliği").to_string())
}
