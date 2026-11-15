use serde_json::Value;
use std::io::Read;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tahta_common::{sha256_hex, UpdateManifest};

static UPDATING: AtomicBool = AtomicBool::new(false);
static LAST_VERSION: Mutex<Option<String>> = Mutex::new(None);
static LAST_GITHUB_CHECK: Mutex<Option<Instant>> = Mutex::new(None);

const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");
const GITHUB_REPO: &str = env!("TAHTA_GITHUB_REPO");
const GITHUB_CHECK_INTERVAL: Duration = Duration::from_secs(6 * 60 * 60);

fn parse_semver(version: &str) -> Option<(u64, u64, u64)> {
    let clean = version.trim().trim_start_matches('v');
    let core = clean.split('-').next()?;
    let mut parts = core.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next().unwrap_or("0").parse().ok()?;
    let patch = parts.next().unwrap_or("0").parse().ok()?;
    Some((major, minor, patch))
}

pub fn is_newer(version: &str) -> bool {
    match (parse_semver(version), parse_semver(CURRENT_VERSION)) {
        (Some(next), Some(curr)) => next > curr,
        _ => false,
    }
}

pub fn manifest_from_command(command: &Value) -> Option<UpdateManifest> {
    let meta = &command["meta"];
    if !meta.is_object() {
        return None;
    }
    serde_json::from_value::<UpdateManifest>(meta.clone()).ok()
}

fn target_asset(manifest: &UpdateManifest) -> Option<(&str, Option<&str>)> {
    #[cfg(windows)]
    {
        manifest.windows_url.as_deref().map(|url| (url, manifest.sha256_windows.as_deref()))
    }
    #[cfg(unix)]
    {
        manifest.linux_url.as_deref().map(|url| (url, manifest.sha256_linux.as_deref()))
    }
    #[cfg(not(any(windows, unix)))]
    {
        let _ = manifest;
        None
    }
}

fn download_bytes(url: &str) -> Result<Vec<u8>, String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("bad_url".into());
    }
    let response = ureq::get(url).timeout(std::time::Duration::from_secs(60)).call().map_err(|e| e.to_string())?;
    let mut bytes = Vec::new();
    response.into_reader().take(256 * 1024 * 1024).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
    if bytes.is_empty() {
        return Err("empty_update".into());
    }
    Ok(bytes)
}

#[cfg(unix)]
fn apply_package(bytes: &[u8], version: &str) {
    let safe_version: String = version.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '.').collect();
    let deb_path = std::env::temp_dir().join(format!("tahtakilit-update-{safe_version}.deb"));
    if std::fs::write(&deb_path, bytes).is_err() {
        return;
    }
    let script = format!("sleep 1; dpkg -i \"{}\" || apt-get install -f -y", deb_path.display());
    let started = Command::new("systemd-run").args(["--no-block", "--unit=tahtakilit-update", "/bin/sh", "-c", &script]).status();
    if !matches!(started, Ok(status) if status.success()) {
        let _ = Command::new("setsid").args(["/bin/sh", "-c", &script]).spawn();
    }
}

#[cfg(windows)]
fn apply_package(bytes: &[u8], version: &str) {
    use std::os::windows::process::CommandExt;

    const CREATE_NO_WINDOW: u32 = 0x08000000;
    let safe_version: String = version.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '.').collect();
    let exe_path = std::env::temp_dir().join(format!("tahtakilit-update-{safe_version}.exe"));
    if std::fs::write(&exe_path, bytes).is_err() {
        return;
    }
    let line = format!("ping -n 3 127.0.0.1 >nul & \"{}\" /S", exe_path.display());
    if Command::new("cmd").args(["/C", &line]).creation_flags(CREATE_NO_WINDOW).spawn().is_ok() {
        std::process::exit(0);
    }
}

pub fn schedule(manifest: UpdateManifest) {
    if !is_newer(&manifest.version) {
        return;
    }
    let Some((url, expected_sha)) = target_asset(&manifest) else {
        return;
    };
    let url = url.trim().to_string();
    let expected_sha = expected_sha.map(|s| s.trim().to_ascii_lowercase());
    if url.is_empty() {
        return;
    }
    {
        let mut last = LAST_VERSION.lock().unwrap_or_else(|p| p.into_inner());
        if last.as_deref() == Some(manifest.version.as_str()) {
            return;
        }
        if UPDATING.swap(true, Ordering::SeqCst) {
            return;
        }
        *last = Some(manifest.version.clone());
    }
    let version = manifest.version.clone();
    std::thread::spawn(move || {
        if let Ok(bytes) = download_bytes(&url) {
            let valid = match expected_sha.as_deref() {
                Some(expected) if !expected.is_empty() => sha256_hex(&bytes) == expected,
                _ => true,
            };
            if valid {
                apply_package(&bytes, &version);
            }
        }
        UPDATING.store(false, Ordering::SeqCst);
    });
}

pub fn check_github_release() {
    let repo = GITHUB_REPO.trim();
    if repo.is_empty() || UPDATING.load(Ordering::SeqCst) {
        return;
    }
    {
        let mut last = LAST_GITHUB_CHECK.lock().unwrap_or_else(|p| p.into_inner());
        if last.is_some_and(|at| at.elapsed() < GITHUB_CHECK_INTERVAL) {
            return;
        }
        *last = Some(Instant::now());
    }
    let url = format!("https://api.github.com/repos/{repo}/releases/latest");
    std::thread::spawn(move || {
        let Ok(response) = ureq::get(&url)
            .set("Accept", "application/vnd.github+json")
            .set("User-Agent", "SmartboardLock-Updater")
            .timeout(Duration::from_secs(15))
            .call()
        else {
            return;
        };
        let Ok(body) = response.into_string() else {
            return;
        };
        let Ok(release) = serde_json::from_str::<Value>(&body) else {
            return;
        };
        let Some(tag) = release["tag_name"].as_str() else {
            return;
        };
        let version = tag.trim().trim_start_matches('v').to_string();
        if !is_newer(&version) {
            return;
        }
        let assets = release["assets"].as_array().cloned().unwrap_or_default();
        let find_url = |suffix: &str| {
            assets.iter().find_map(|asset| {
                let name = asset["name"].as_str()?.to_ascii_lowercase();
                if name.ends_with(suffix) {
                    asset["browser_download_url"].as_str().map(str::to_string)
                } else {
                    None
                }
            })
        };
        schedule(UpdateManifest {
            version,
            windows_url: find_url(".exe"),
            linux_url: find_url(".deb"),
            sha256_windows: None,
            sha256_linux: None,
        });
    });
}
