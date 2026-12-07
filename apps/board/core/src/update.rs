use crate::store::{read_json_checked, write_json};
use crate::Diagnostics;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tahta_common::{sha256_hex, UpdateManifest};

const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");
const RETRY_DELAY: Duration = Duration::from_secs(60);
const DOWNLOAD_LIMIT: u64 = 256 * 1024 * 1024;

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Stage { Queued, Downloading, Verified, Installing, Failed, Blocked, Restarted }

impl Stage {
    fn as_str(self) -> &'static str {
        match self {
            Self::Queued => "queued", Self::Downloading => "downloading", Self::Verified => "verified",
            Self::Installing => "installing", Self::Failed => "failed", Self::Blocked => "blocked", Self::Restarted => "restarted",
        }
    }
}

#[derive(Clone, Serialize, Deserialize)]
struct Progress {
    manifest: UpdateManifest,
    command_id: Option<String>,
    stage: Stage,
}

#[derive(Default)]
struct Inner {
    progress: Option<Progress>,
    retry_after: Option<Instant>,
}

pub(crate) struct Updater {
    directory: PathBuf,
    inner: Mutex<Inner>,
    diagnostics: Arc<Diagnostics>,
}

fn parse_semver(version: &str) -> Option<(u64, u64, u64)> {
    let mut parts = version.trim().trim_start_matches('v').split('.');
    let parsed = (parts.next()?.parse().ok()?, parts.next()?.parse().ok()?, parts.next()?.parse().ok()?);
    parts.next().is_none().then_some(parsed)
}

pub fn is_newer(version: &str) -> bool {
    matches!((parse_semver(version), parse_semver(CURRENT_VERSION)), (Some(next), Some(current)) if next > current)
}

pub fn manifest_from_command(command: &Value) -> Option<UpdateManifest> {
    serde_json::from_value(command["meta"].clone()).ok()
}

pub fn manifest_hash(manifest: &UpdateManifest) -> String {
    sha256_hex(&serde_json::to_vec(&(
        &manifest.version, &manifest.windows_url, &manifest.linux_url, &manifest.sha256_windows, &manifest.sha256_linux,
    )).expect("manifest serialization"))
}

fn target_asset(manifest: &UpdateManifest) -> Result<(&str, &str), &'static str> {
    #[cfg(windows)]
    let asset = (manifest.windows_url.as_deref(), manifest.sha256_windows.as_deref());
    #[cfg(not(windows))]
    let asset = (manifest.linux_url.as_deref(), manifest.sha256_linux.as_deref());
    let url = asset.0.filter(|url| url.starts_with("https://")).ok_or("update_https_required")?;
    let digest = asset.1.filter(|digest| digest.len() == 64 && digest.bytes().all(|byte| byte.is_ascii_hexdigit())).ok_or("update_digest_required")?;
    Ok((url, digest))
}

impl Updater {
    pub(crate) fn new(directory: &Path, diagnostics: Arc<Diagnostics>) -> Arc<Self> {
        let loaded = read_json_checked::<Progress>(&directory.join("update-status.json"));
        if let Err(ref error) = loaded {
            diagnostics.failure("update_status_read", &format!("{:?}", error.kind()), json!({}));
        }
        let mut progress = loaded.ok().flatten();
        if let Some(progress) = &mut progress {
            if parse_semver(&progress.manifest.version).is_some() && parse_semver(&progress.manifest.version) == parse_semver(CURRENT_VERSION) {
                progress.stage = Stage::Restarted;
                diagnostics.event("update_restarted", json!({ "version": CURRENT_VERSION, "commandId": progress.command_id }));
            } else if matches!(progress.stage, Stage::Downloading | Stage::Verified) {
                progress.stage = Stage::Queued;
            }
        }
        Arc::new(Self { directory: directory.into(), diagnostics, inner: Mutex::new(Inner { progress, retry_after: None }) })
    }

    fn save(&self, progress: &Progress) -> Result<(), &'static str> {
        write_json(&self.directory.join("update-status.json"), progress).map_err(|error| {
            self.diagnostics.failure("update_status_write", &format!("{:?}", error.kind()), json!({}));
            "update_storage"
        })
    }

    pub(crate) fn schedule(self: &Arc<Self>, manifest: UpdateManifest, command_id: Option<&str>) -> Result<(), &'static str> {
        if parse_semver(&manifest.version) == parse_semver(CURRENT_VERSION) { return Ok(()); }
        if !is_newer(&manifest.version) { return Err("update_version_invalid"); }
        target_asset(&manifest)?;
        {
            let mut inner = self.inner.lock().unwrap_or_else(|error| error.into_inner());
            if let Some(current) = &inner.progress {
                if current.manifest == manifest { return Ok(()); }
                if matches!(current.stage, Stage::Downloading | Stage::Verified | Stage::Installing) { return Err("update_busy"); }
            }
            let progress = Progress { manifest, command_id: command_id.map(str::to_owned), stage: Stage::Queued };
            self.save(&progress)?;
            inner.progress = Some(progress);
            inner.retry_after = None;
        }
        self.retry();
        Ok(())
    }

    pub(crate) fn progress(&self) -> Value {
        let inner = self.inner.lock().unwrap_or_else(|error| error.into_inner());
        inner.progress.as_ref().map_or(Value::Null, |progress| json!({
            "stage": progress.stage.as_str(), "version": progress.manifest.version, "commandId": progress.command_id,
        }))
    }

    fn result_path(&self) -> PathBuf {
        self.directory.join("update-installer.exit")
    }

    pub(crate) fn retry(self: &Arc<Self>) {
        let mut inner = self.inner.lock().unwrap_or_else(|error| error.into_inner());
        let Some(progress) = inner.progress.clone() else { return; };
        if progress.stage == Stage::Installing {
            if let Ok(exit) = fs::read_to_string(self.result_path()) {
                let failure = if exit.trim() == "0" { "restart_pending" } else { "installer_exit" };
                if failure == "installer_exit" {
                    self.diagnostics.failure("update_failed", failure, json!({ "version": progress.manifest.version, "commandId": progress.command_id, "exitCode": exit.trim().parse::<i32>().ok() }));
                    if let Some(current) = inner.progress.as_mut() {
                        current.stage = Stage::Failed;
                        let _ = self.save(current);
                    }
                    inner.retry_after = Some(Instant::now() + RETRY_DELAY);
                } else {
                    self.diagnostics.failure("update_waiting", failure, json!({ "version": progress.manifest.version }));
                }
            }
            return;
        }
        if !matches!(progress.stage, Stage::Queued | Stage::Failed) || inner.retry_after.is_some_and(|time| time > Instant::now()) { return; }
        if let Some(current) = inner.progress.as_mut() { current.stage = Stage::Downloading; }
        drop(inner);
        let updater = Arc::clone(self);
        std::thread::spawn(move || updater.run(&progress));
    }

    fn record(&self, stage: Stage, reason: Option<&'static str>) -> Result<(), &'static str> {
        let mut inner = self.inner.lock().unwrap_or_else(|error| error.into_inner());
        let progress = inner.progress.as_mut().ok_or("update_storage")?;
        progress.stage = stage;
        let result = self.save(progress);
        let fields = json!({ "stage": stage.as_str(), "version": progress.manifest.version, "commandId": progress.command_id, "reason": reason });
        self.diagnostics.event("update_stage", fields);
        if stage == Stage::Failed { inner.retry_after = Some(Instant::now() + RETRY_DELAY); }
        result
    }

    fn run(&self, progress: &Progress) {
        let result = (|| -> Result<(), &'static str> {
            self.record(Stage::Downloading, None)?;
            let (url, expected) = target_asset(&progress.manifest)?;
            let response = ureq::AgentBuilder::new().https_only(true).timeout(Duration::from_secs(60)).build()
                .get(url).call().map_err(|_| "download_failed")?;
            let mut bytes = Vec::new();
            response.into_reader().take(DOWNLOAD_LIMIT + 1).read_to_end(&mut bytes).map_err(|_| "download_failed")?;
            if bytes.is_empty() || bytes.len() as u64 > DOWNLOAD_LIMIT { return Err("package_size_invalid"); }
            if !sha256_hex(&bytes).eq_ignore_ascii_case(expected) { return Err("digest_mismatch"); }
            let package = self.directory.join(if cfg!(windows) { "update.exe" } else { "update.deb" });
            fs::write(&package, bytes).map_err(|_| "package_write_failed")?;
            match fs::remove_file(self.result_path()) {
                Ok(()) => {}
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
                Err(_) => return Err("update_storage"),
            }
            self.record(Stage::Verified, None)?;
            self.record(Stage::Installing, None)?;
            apply_package(&package, &self.result_path())
        })();
        if let Err(reason) = result {
            let stage = if matches!(reason, "digest_mismatch" | "package_size_invalid" | "update_digest_required" | "update_https_required") { Stage::Blocked } else { Stage::Failed };
            let _ = self.record(stage, Some(reason));
        }
    }
}

#[cfg(unix)]
fn apply_package(package: &Path, result_path: &Path) -> Result<(), &'static str> {
    let script = r#"apt-get install -y "$1"; status=$?; printf '%s\n' "$status" > "$2"; exit "$status""#;
    let status = Command::new("systemd-run")
        .args(["--no-block", "--collect", "--unit=tahtakilit-update", "/bin/sh", "-c", script, "tahtakilit-update"])
        .arg(package).arg(result_path).status().map_err(|_| "installer_start_failed")?;
    status.success().then_some(()).ok_or("installer_start_failed")
}

#[cfg(windows)]
fn apply_package(package: &Path, result_path: &Path) -> Result<(), &'static str> {
    use std::os::windows::process::CommandExt;
    let quote = |path: &Path| format!("'{}'", path.to_string_lossy().replace('\'', "''"));
    let current = std::env::current_exe().map_err(|_| "installer_start_failed")?;
    let script = format!(
        "Start-Sleep -Seconds 3; $code = 1; try {{ $p = Start-Process -FilePath {} -ArgumentList '/S' -Wait -PassThru -ErrorAction Stop; $code = $p.ExitCode }} finally {{ [IO.File]::WriteAllText({}, [string]$code); if ($code -ne 0) {{ Start-Process -FilePath {} }} }}",
        quote(package), quote(result_path), quote(&current),
    );
    Command::new("powershell.exe").args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .creation_flags(0x08000000).spawn().map_err(|_| "installer_start_failed")?;
    std::process::exit(0);
}

#[cfg(not(any(unix, windows)))]
fn apply_package(_: &Path, _: &Path) -> Result<(), &'static str> {
    Err("installer_platform_unsupported")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn manifest(version: &str) -> UpdateManifest {
        let digest = sha256_hex(b"test fixture");
        UpdateManifest {
            version: version.into(),
            windows_url: Some("https://example.invalid/board.exe".into()),
            linux_url: Some("https://example.invalid/board.deb".into()),
            sha256_windows: Some(digest.clone()),
            sha256_linux: Some(digest),
        }
    }

    fn prepare(stage: Stage, version: &str) -> (tempfile::TempDir, Arc<Updater>) {
        let directory = tempfile::tempdir().unwrap();
        let progress = Progress { manifest: manifest(version), command_id: Some("test-update".into()), stage };
        write_json(&directory.path().join("update-status.json"), &progress).unwrap();
        let updater = Updater::new(directory.path(), Arc::new(Diagnostics::new(directory.path())));
        (directory, updater)
    }

    #[test]
    fn rejects_missing_verification_data_before_scheduling() {
        let directory = tempfile::tempdir().unwrap();
        let updater = Updater::new(directory.path(), Arc::new(Diagnostics::new(directory.path())));
        let mut missing = manifest("999.0.0");
        missing.sha256_windows = None;
        missing.sha256_linux = None;
        assert_eq!(updater.schedule(missing, Some("test-update")), Err("update_digest_required"));

        let mut insecure = manifest("999.0.0");
        insecure.windows_url = Some("http://example.invalid/board.exe".into());
        insecure.linux_url = Some("http://example.invalid/board.deb".into());
        assert_eq!(updater.schedule(insecure, Some("test-update")), Err("update_https_required"));
        assert_eq!(updater.progress(), Value::Null);
        assert!(!directory.path().join("update-status.json").exists());
    }

    #[test]
    fn restart_preserves_the_command_and_reports_its_actual_version() {
        for stage in [Stage::Downloading, Stage::Verified] {
            let (_directory, updater) = prepare(stage, "999.0.0");
            assert_eq!(updater.progress(), json!({ "stage": "queued", "version": "999.0.0", "commandId": "test-update" }));
        }
        let (_directory, updater) = prepare(Stage::Installing, CURRENT_VERSION);
        assert_eq!(updater.progress(), json!({ "stage": "restarted", "version": CURRENT_VERSION, "commandId": "test-update" }));
    }

    #[test]
    fn installer_failure_is_saved_and_immediate_retry_is_deferred() {
        let (directory, updater) = prepare(Stage::Installing, "999.0.0");
        fs::write(updater.result_path(), "1").unwrap();
        updater.retry();
        updater.retry();
        assert_eq!(updater.progress()["stage"], "failed");
        let reopened = Updater::new(directory.path(), Arc::new(Diagnostics::new(directory.path())));
        assert_eq!(reopened.progress()["stage"], "failed");
    }
}
