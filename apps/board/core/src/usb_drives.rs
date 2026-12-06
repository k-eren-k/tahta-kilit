use serde_json::Value;
use std::path::Path;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};

static POWER_EVENT_PENDING: AtomicBool = AtomicBool::new(false);

pub fn trigger_power_event() {
    POWER_EVENT_PENDING.store(true, Ordering::SeqCst);
}

pub fn take_power_event() -> bool {
    POWER_EVENT_PENDING.swap(false, Ordering::SeqCst)
}

pub fn start_event_watcher() {
    #[cfg(target_os = "windows")]
    windows_device_events::ensure_watcher();
}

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

pub fn has_key_file(mountpoint: &str) -> bool {
    let base = Path::new(mountpoint);
    base.join(".tahtakilit").join("anahtar.tkk").is_file()
        || base.join("tahtakilit").join("anahtar.tkk").is_file()
        || base.join("anahtar.tkk").is_file()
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

fn scan_linux_key_mounts(existing: &mut Vec<UsbDrive>) {
    let known: std::collections::HashSet<String> = existing
        .iter()
        .flat_map(|drive| drive.mountpoints.iter().cloned())
        .collect();
    for root in ["/media", "/run/media", "/mnt"] {
        let Ok(entries) = std::fs::read_dir(root) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let candidates = std::fs::read_dir(&path)
                .ok()
                .into_iter()
                .flatten()
                .flatten()
                .map(|sub| sub.path())
                .filter(|sub| sub.is_dir())
                .chain(std::iter::once(path));
            for candidate in candidates {
                let mount = candidate.to_string_lossy().to_string();
                if !known.contains(&mount) && has_key_file(&mount) {
                    let serial = candidate
                        .file_name()
                        .and_then(|name| name.to_str())
                        .unwrap_or("USB")
                        .to_string();
                    existing.push(UsbDrive {
                        serial,
                        mountpoints: vec![mount],
                    });
                }
            }
        }
    }
}

pub struct LsblkProvider;

impl UsbProvider for LsblkProvider {
    fn list(&self) -> Vec<UsbDrive> {
        let mut drives = match Command::new("timeout")
            .args(["3s", "lsblk", "-J", "-o", "NAME,SERIAL,MOUNTPOINT,TRAN"])
            .output()
        {
            Ok(output) if output.status.success() => {
                parse_lsblk(&String::from_utf8_lossy(&output.stdout))
            }
            Ok(output) => {
                let reason = if output.status.code() == Some(124) { "timeout" } else { "command_failed" };
                eprintln!("USB taraması: {reason}");
                Vec::new()
            }
            Err(error) => {
                eprintln!("lsblk USB taraması başlatılamadı: {error}");
                Vec::new()
            }
        };
        scan_linux_key_mounts(&mut drives);
        drives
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
fn scan_windows_drives() -> Vec<UsbDrive> {
    use std::ptr::null_mut;
    use windows_sys::Win32::Storage::FileSystem::{
        GetDriveTypeW, GetLogicalDrives, GetVolumeInformationW,
    };

    const DRIVE_REMOVABLE: u32 = 2;
    const DRIVE_FIXED: u32 = 3;

    let mask = unsafe { GetLogicalDrives() };
    if mask == 0 {
        return Vec::new();
    }
    let mut drives = Vec::new();
    for bit in 0..26u8 {
        if (mask & (1u32 << bit)) == 0 {
            continue;
        }
        let letter = (b'A' + bit) as char;
        let mountpoint = format!("{letter}:\\");
        let wide: [u16; 4] = [letter as u16, b':' as u16, b'\\' as u16, 0];
        let drive_type = unsafe { GetDriveTypeW(wide.as_ptr()) };
        if drive_type != DRIVE_REMOVABLE && !(drive_type == DRIVE_FIXED && has_key_file(&mountpoint)) {
            continue;
        }
        let mut serial_num: u32 = 0;
        let ok = unsafe {
            GetVolumeInformationW(
                wide.as_ptr(),
                null_mut(),
                0,
                &mut serial_num,
                null_mut(),
                null_mut(),
                null_mut(),
                0,
            )
        };
        let serial = if ok != 0 && serial_num != 0 {
            format!("{serial_num:08X}")
        } else {
            format!("{letter}:")
        };
        drives.push(UsbDrive {
            serial,
            mountpoints: vec![mountpoint],
        });
    }
    drives
}

#[cfg(target_os = "windows")]
mod windows_device_events {
    use super::{scan_windows_drives, UsbDrive};
    use std::mem::{size_of, zeroed};
    use std::ptr::{null, null_mut};
    use std::sync::mpsc::{sync_channel, SyncSender};
    use std::sync::{Mutex, OnceLock};
    use std::thread;
    use std::time::{Duration, Instant};
    use windows_sys::core::GUID;
    use windows_sys::Win32::Foundation::{GetLastError, HWND, LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, RegisterClassW,
        RegisterDeviceNotificationW, TranslateMessage, DBT_DEVICEARRIVAL, DBT_DEVICEREMOVECOMPLETE,
        DBT_DEVTYP_DEVICEINTERFACE, DEVICE_NOTIFY_WINDOW_HANDLE, DEV_BROADCAST_DEVICEINTERFACE_W,
        MSG, WM_DEVICECHANGE, WNDCLASSW,
    };

    const VOLUME_INTERFACE: GUID = GUID::from_u128(0x53f5630d_b6bf_11d0_94f2_00a0c91efb8b);
    const RESCAN_DELAY: Duration = Duration::from_millis(80);
    const WM_QUERYENDSESSION: u32 = 0x0011;
    const WM_ENDSESSION: u32 = 0x0016;
    const WM_POWERBROADCAST: u32 = 0x0218;
    const PBT_APMSUSPEND: usize = 0x0004;
    const PBT_APMRESUMECRITICAL: usize = 0x0006;
    const PBT_APMRESUMESUSPEND: usize = 0x0007;
    const PBT_APMRESUMEAUTOMATIC: usize = 0x0012;

    static LAST_DEVICE_CHANGE: Mutex<Option<Instant>> = Mutex::new(None);
    static CACHED_DRIVES: Mutex<Vec<UsbDrive>> = Mutex::new(Vec::new());
    static WATCHER_STARTED: OnceLock<bool> = OnceLock::new();

    fn take_ready_device_change(last_change: &mut Option<Instant>, now: Instant) -> bool {
        if last_change.is_some_and(|at| now.duration_since(at) >= RESCAN_DELAY) {
            *last_change = None;
            true
        } else {
            false
        }
    }

    unsafe extern "system" fn device_window_proc(
        window: HWND,
        message: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if message == WM_DEVICECHANGE
            && (wparam == DBT_DEVICEARRIVAL as WPARAM
                || wparam == DBT_DEVICEREMOVECOMPLETE as WPARAM)
        {
            *LAST_DEVICE_CHANGE
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(Instant::now());
            return 1;
        }
        if message == WM_POWERBROADCAST {
            let event = wparam as usize;
            if event == PBT_APMSUSPEND
                || event == PBT_APMRESUMECRITICAL
                || event == PBT_APMRESUMESUSPEND
                || event == PBT_APMRESUMEAUTOMATIC
            {
                super::trigger_power_event();
            }
            return 1;
        }
        if message == WM_QUERYENDSESSION || message == WM_ENDSESSION {
            super::trigger_power_event();
        }
        DefWindowProcW(window, message, wparam, lparam)
    }

    fn watcher_thread(ready: SyncSender<bool>) {
        let class_name: Vec<u16> = "TahtaKilitUsbDeviceWatcher\0".encode_utf16().collect();
        let instance = unsafe { GetModuleHandleW(null()) };
        if instance.is_null() {
            eprintln!("Windows USB olay dinleyicisi başlatılamadı: {}", unsafe {
                GetLastError()
            });
            let _ = ready.send(false);
            return;
        }
        let window_class = WNDCLASSW {
            style: 0,
            lpfnWndProc: Some(device_window_proc),
            cbClsExtra: 0,
            cbWndExtra: 0,
            hInstance: instance,
            hIcon: null_mut(),
            hCursor: null_mut(),
            hbrBackground: null_mut(),
            lpszMenuName: null(),
            lpszClassName: class_name.as_ptr(),
        };
        if unsafe { RegisterClassW(&window_class) } == 0 {
            eprintln!(
                "Windows USB olay dinleyicisi sınıfı kaydedilemedi: {}",
                unsafe { GetLastError() }
            );
            let _ = ready.send(false);
            return;
        }
        let window = unsafe {
            CreateWindowExW(
                0,
                class_name.as_ptr(),
                class_name.as_ptr(),
                0,
                0,
                0,
                0,
                0,
                null_mut(),
                null_mut(),
                instance,
                null(),
            )
        };
        if window.is_null() {
            eprintln!("Windows USB olay penceresi oluşturulamadı: {}", unsafe {
                GetLastError()
            });
            let _ = ready.send(false);
            return;
        }
        let filter = DEV_BROADCAST_DEVICEINTERFACE_W {
            dbcc_size: size_of::<DEV_BROADCAST_DEVICEINTERFACE_W>() as u32,
            dbcc_devicetype: DBT_DEVTYP_DEVICEINTERFACE,
            dbcc_reserved: 0,
            dbcc_classguid: VOLUME_INTERFACE,
            dbcc_name: [0],
        };
        let notification = unsafe {
            RegisterDeviceNotificationW(
                window,
                &filter as *const _ as *const _,
                DEVICE_NOTIFY_WINDOW_HANDLE,
            )
        };
        if notification.is_null() {
            eprintln!("Windows USB olay bildirimi kaydedilemedi: {}", unsafe {
                GetLastError()
            });
            let _ = ready.send(false);
            return;
        }
        if ready.send(true).is_err() {
            return;
        }
        let _notification = notification;
        let mut message: MSG = unsafe { zeroed() };
        loop {
            let result = unsafe { GetMessageW(&mut message, null_mut(), 0, 0) };
            if result <= 0 {
                if result < 0 {
                    eprintln!("Windows USB olay dinleyicisi durdu: {}", unsafe {
                        GetLastError()
                    });
                }
                return;
            }
            unsafe {
                TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        }
    }

    pub(super) fn ensure_watcher() {
        WATCHER_STARTED.get_or_init(|| {
            let (ready_sender, ready_receiver) = sync_channel(0);
            if let Err(error) = thread::Builder::new()
                .name("usb-device-events".into())
                .spawn(move || watcher_thread(ready_sender))
            {
                eprintln!("Windows USB olay dinleyicisi başlatılamadı: {error}");
                return false;
            }
            ready_receiver.recv().unwrap_or(false)
        });
    }

    pub fn list() -> Vec<UsbDrive> {
        ensure_watcher();
        {
            let mut last_change = LAST_DEVICE_CHANGE
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            let _ = take_ready_device_change(&mut last_change, Instant::now());
        }
        let drives = scan_windows_drives();
        *CACHED_DRIVES
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = drives.clone();
        drives
    }

    #[cfg(test)]
    mod tests {
        use super::{take_ready_device_change, RESCAN_DELAY};
        use std::time::{Duration, Instant};

        #[test]
        fn schedules_scan_only_after_device_change_settles() {
            let changed_at = Instant::now();
            let mut last_change = None;
            assert!(!take_ready_device_change(&mut last_change, changed_at));

            last_change = Some(changed_at);
            assert!(!take_ready_device_change(
                &mut last_change,
                changed_at + RESCAN_DELAY - Duration::from_millis(1)
            ));
            assert!(take_ready_device_change(
                &mut last_change,
                changed_at + RESCAN_DELAY
            ));
            assert!(!take_ready_device_change(
                &mut last_change,
                changed_at + RESCAN_DELAY + Duration::from_secs(1)
            ));
        }
    }
}

#[cfg(target_os = "windows")]
impl UsbProvider for WindowsUsbProvider {
    fn list(&self) -> Vec<UsbDrive> {
        windows_device_events::list()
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
