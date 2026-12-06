use chrono::{Local, TimeZone};
use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use tahta_board_core::clock::NowFn;
use tahta_board_core::http::{Request, Response, Transport, TransportError};
use tahta_board_core::usb_drives::{UsbDrive, UsbProvider};
use tahta_board_core::{Daemon, DaemonOptions};

#[derive(Clone, Default)]
pub struct FakeUsb {
    pub drives: Arc<Mutex<Vec<UsbDrive>>>,
    pub files: Arc<Mutex<HashMap<String, String>>>,
    pub list_calls: Arc<AtomicUsize>,
}

impl FakeUsb {
    pub fn insert(&self, serial: &str, mountpoint: &str, key_text: Option<&str>) {
        self.drives.lock().unwrap().push(UsbDrive { serial: serial.into(), mountpoints: vec![mountpoint.into()] });
        if let Some(text) = key_text {
            self.files.lock().unwrap().insert(mountpoint.into(), text.into());
        }
    }
}

struct Provider(FakeUsb);

impl UsbProvider for Provider {
    fn list(&self) -> Vec<UsbDrive> {
        self.0.list_calls.fetch_add(1, Ordering::SeqCst);
        self.0.drives.lock().unwrap().clone()
    }
}

struct SwitchableTransport {
    inner: Arc<dyn Transport>,
    reachable: Arc<AtomicBool>,
}

impl Transport for SwitchableTransport {
    fn send(&self, request: &Request) -> Result<Response, TransportError> {
        if !self.reachable.load(Ordering::SeqCst) {
            return Err(TransportError::Connection);
        }
        self.inner.send(request)
    }
}

pub struct Rig {
    pub daemon: Arc<Daemon>,
    pub usb: FakeUsb,
    pub skew_ms: Arc<AtomicI64>,
    pub uninstalled: Arc<AtomicBool>,
    pub reachable: Arc<AtomicBool>,
}

pub fn build_rig(api_url: &str, directory: &Path) -> Rig {
    let usb = FakeUsb::default();
    let skew_ms = Arc::new(AtomicI64::new(0));
    let skew = Arc::clone(&skew_ms);
    let uninstalled = Arc::new(AtomicBool::new(false));
    let flag = Arc::clone(&uninstalled);
    let wall: NowFn = tahta_board_core::clock::wall_clock();
    let boot = wall();
    let start = Local.with_ymd_and_hms(2026, 10, 26, 10, 0, 0).single().expect("test saati").timestamp_millis();
    let mut options = DaemonOptions::new(api_url, directory.to_path_buf());
    let reachable = Arc::new(AtomicBool::new(true));
    options.transport = Arc::new(SwitchableTransport { inner: options.transport, reachable: Arc::clone(&reachable) });
    options.system_now = Arc::new(move || start + (wall() - boot) + skew.load(Ordering::SeqCst));
    options.hostname = "test-tahta".into();
    options.long_poll_ms = 0;
    options.on_uninstall = Box::new(move || flag.store(true, Ordering::SeqCst));
    options.usb_provider = Box::new(Provider(usb.clone()));
    let files = Arc::clone(&usb.files);
    options.read_key_file = Box::new(move |mountpoint| files.lock().unwrap().get(mountpoint).cloned());
    Rig { daemon: Arc::new(Daemon::new(options)), usb, skew_ms, uninstalled, reachable }
}
