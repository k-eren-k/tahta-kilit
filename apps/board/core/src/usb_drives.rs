use serde_json::Value;
use std::process::Command;

#[derive(Debug, Clone)]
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
    let mut found: Vec<String> = device["mountpoint"].as_str().map(str::to_string).into_iter().collect();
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
    let devices = parsed["blockdevices"].as_array().cloned().unwrap_or_default();
    devices
        .iter()
        .filter(|device| device["tran"].as_str() == Some("usb"))
        .filter_map(|device| {
            let serial = device["serial"].as_str()?.trim().to_string();
            (!serial.is_empty()).then(|| UsbDrive { serial, mountpoints: collect_mountpoints(device) })
        })
        .collect()
}

pub struct LsblkProvider;

impl UsbProvider for LsblkProvider {
    fn list(&self) -> Vec<UsbDrive> {
        match Command::new("lsblk").args(["-J", "-o", "NAME,SERIAL,MOUNTPOINT,TRAN"]).output() {
            Ok(output) if output.status.success() => parse_lsblk(&String::from_utf8_lossy(&output.stdout)),
            _ => Vec::new(),
        }
    }
}

pub struct NoUsb;

impl UsbProvider for NoUsb {
    fn list(&self) -> Vec<UsbDrive> {
        Vec::new()
    }
}

pub fn default_provider() -> Box<dyn UsbProvider> {
    if cfg!(target_os = "linux") {
        Box::new(LsblkProvider)
    } else {
        Box::new(NoUsb)
    }
}
