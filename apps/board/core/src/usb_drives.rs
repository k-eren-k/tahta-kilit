use serde_json::Value;
use std::process::Command;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UsbDrive {
    pub serial: String,
    pub mountpoints: Vec<String>,
}

pub trait UsbProvider: Send + Sync {
    fn list(&self) -> Vec<UsbDrive>;
}

pub fn normalize_serial(serial: &str) -> String {
    serial.trim().to_uppercase()
}

fn collect_mountpoints(device: &Value) -> Vec<String> {
    let mut found: Vec<String> = device["mountpoint"]
        .as_str()
        .map(str::to_string)
        .into_iter()
        .collect();
    if let Some(mountpoints) = device["mountpoints"].as_array() {
        found.extend(
            mountpoints
                .iter()
                .filter_map(Value::as_str)
                .map(str::to_string),
        );
    }
    if let Some(children) = device["children"].as_array() {
        for child in children {
            found.extend(collect_mountpoints(child));
        }
    }
    found
}

pub fn parse_lsblk(text: &str) -> Vec<UsbDrive> {
    let Ok(parsed) = serde_json::from_str::<Value>(text) else {
        return Vec::new();
    };
    let devices = parsed["blockdevices"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    devices
        .iter()
        .filter(|device| {
            device["tran"]
                .as_str()
                .is_some_and(|tran| tran.eq_ignore_ascii_case("usb"))
        })
        .filter_map(|device| {
            let serial = device["serial"]
                .as_str()
                .map(str::trim)
                .filter(|serial| !serial.is_empty())
                .or_else(|| device["name"].as_str())?
                .to_string();
            (!serial.is_empty()).then(|| UsbDrive {
                serial,
                mountpoints: collect_mountpoints(device),
            })
        })
        .collect()
}

pub struct LsblkProvider;

impl UsbProvider for LsblkProvider {
    fn list(&self) -> Vec<UsbDrive> {
        match Command::new("lsblk")
            .args(["-J", "-o", "NAME,SERIAL,MOUNTPOINT,TRAN"])
            .output()
        {
            Ok(output) if output.status.success() => {
                parse_lsblk(&String::from_utf8_lossy(&output.stdout))
            }
            Ok(output) => {
                eprintln!(
                    "lsblk USB taraması başarısız: {}",
                    String::from_utf8_lossy(&output.stderr).trim()
                );
                Vec::new()
            }
            Err(error) => {
                eprintln!("lsblk USB taraması başlatılamadı: {error}");
                Vec::new()
            }
        }
    }
}

pub fn parse_windows_drives(text: &str) -> Vec<UsbDrive> {
    let Ok(parsed) = serde_json::from_str::<Value>(text) else {
        return Vec::new();
    };
    let devices = match parsed {
        Value::Array(devices) => devices,
        Value::Object(object) => vec![Value::Object(object)],
        _ => Vec::new(),
    };
    devices
        .iter()
        .filter_map(|device| {
            let serial = device["serial"]
                .as_str()
                .map(str::trim)
                .filter(|serial| !serial.is_empty())?
                .to_string();
            let mountpoints = match &device["mountpoints"] {
                Value::Array(mountpoints) => mountpoints
                    .iter()
                    .filter_map(Value::as_str)
                    .collect::<Vec<_>>(),
                Value::String(mountpoint) => vec![mountpoint.as_str()],
                _ => return None,
            }
            .into_iter()
            .map(|mountpoint| {
                if mountpoint.ends_with('\\') {
                    mountpoint.to_string()
                } else {
                    format!("{mountpoint}\\")
                }
            })
            .collect::<Vec<_>>();
            (!mountpoints.is_empty()).then_some(UsbDrive {
                serial,
                mountpoints,
            })
        })
        .collect()
}

pub struct WindowsUsbProvider;

#[cfg(target_os = "windows")]
impl UsbProvider for WindowsUsbProvider {
    fn list(&self) -> Vec<UsbDrive> {
        use std::sync::Mutex;
        use std::time::{Duration, Instant};

        static CACHE: Mutex<Option<(Instant, Vec<UsbDrive>)>> = Mutex::new(None);
        if let Some((scanned_at, drives)) = CACHE
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .as_ref()
        {
            if scanned_at.elapsed() < Duration::from_millis(500) {
                return drives.clone();
            }
        }

        const SCRIPT: &str = r#"
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$drives = @(Get-CimInstance -ClassName Win32_DiskDrive | Where-Object { $_.InterfaceType -eq 'USB' } | ForEach-Object {
  $disk = $_
  $serial = [string]$disk.SerialNumber
  if ([string]::IsNullOrWhiteSpace($serial)) { $serial = [string]$disk.PNPDeviceID }
  if ([string]::IsNullOrWhiteSpace($serial)) { $serial = [string]$disk.DeviceID }
  $mountpoints = @()
  foreach ($partition in @(Get-CimAssociatedInstance -InputObject $disk -Association Win32_DiskDriveToDiskPartition -ErrorAction SilentlyContinue)) {
    foreach ($volume in @(Get-CimAssociatedInstance -InputObject $partition -Association Win32_LogicalDiskToPartition -ErrorAction SilentlyContinue)) {
      if (-not [string]::IsNullOrWhiteSpace([string]$volume.DeviceID)) { $mountpoints += "$($volume.DeviceID)\" }
    }
  }
  if ($mountpoints.Count -gt 0) { [PSCustomObject]@{ serial = $serial.Trim(); mountpoints = $mountpoints } }
})
ConvertTo-Json -InputObject $drives -Compress -Depth 4
"#;
        let drives = match Command::new("powershell.exe")
            .args([
                "-NoLogo",
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                SCRIPT,
            ])
            .output()
        {
            Ok(output) if output.status.success() => {
                parse_windows_drives(&String::from_utf8_lossy(&output.stdout))
            }
            Ok(output) => {
                eprintln!(
                    "Windows USB taraması başarısız: {}",
                    String::from_utf8_lossy(&output.stderr).trim()
                );
                Vec::new()
            }
            Err(error) => {
                eprintln!("Windows USB taraması başlatılamadı: {error}");
                Vec::new()
            }
        };
        *CACHE
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) =
            Some((Instant::now(), drives.clone()));
        drives
    }
}

pub struct NoUsb;

impl UsbProvider for NoUsb {
    fn list(&self) -> Vec<UsbDrive> {
        Vec::new()
    }
}

pub fn default_provider() -> Box<dyn UsbProvider> {
    #[cfg(target_os = "linux")]
    {
        Box::new(LsblkProvider)
    }
    #[cfg(target_os = "windows")]
    {
        Box::new(WindowsUsbProvider)
    }
    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        Box::new(NoUsb)
    }
}

#[cfg(test)]
mod tests {
    use super::{parse_lsblk, parse_windows_drives, UsbDrive};

    #[test]
    fn parses_usb_disk_mountpoints_from_partition_tree() {
        let drives = parse_lsblk(
            r#"{"blockdevices":[{"name":"sda","serial":"  USB-123 ","tran":"usb","children":[{"name":"sda1","mountpoint":null,"mountpoints":["/media/user/flash"]}]}]}"#,
        );
        assert_eq!(
            drives,
            vec![UsbDrive {
                serial: "USB-123".into(),
                mountpoints: vec!["/media/user/flash".into()]
            }]
        );
    }

    #[test]
    fn uses_device_name_when_usb_serial_is_missing() {
        let drives = parse_lsblk(
            r#"{"blockdevices":[{"name":"sdb","serial":null,"tran":"USB","mountpoint":"/media/flash"}]}"#,
        );
        assert_eq!(
            drives,
            vec![UsbDrive {
                serial: "sdb".into(),
                mountpoints: vec!["/media/flash".into()]
            }]
        );
    }

    #[test]
    fn parses_windows_usb_volumes_as_rooted_drive_paths() {
        assert_eq!(
            parse_windows_drives(r#"{"serial":"USB-123","mountpoints":["E:"]}"#),
            vec![UsbDrive {
                serial: "USB-123".into(),
                mountpoints: vec!["E:\\".into()]
            }]
        );
        assert_eq!(
            parse_windows_drives(r#"[{"serial":"USB-456","mountpoints":"F:"}]"#),
            vec![UsbDrive {
                serial: "USB-456".into(),
                mountpoints: vec!["F:\\".into()]
            }]
        );
    }
}
