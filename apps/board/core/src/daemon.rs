use crate::api::{ApiError, BoardApi};
use crate::clock::{wall_clock, Clock, NowFn};
use crate::connection_log::ConnectionLog;
use crate::events::EventQueue;
use crate::http::{Transport, UreqTransport};
use crate::identity::IdentityStore;
use crate::lock::lock_now;
use crate::machine::{Event, State};
use crate::pacing::next_delay_ms;
use crate::pairing::pairing_step;
use crate::poll::{poll_step, sync_state_now};
use crate::runtime::{fresh_runtime, Core, KeyReader, UninstallHook};
use crate::schedule::should_auto_lock;
use crate::usb::{default_read_key_file, usb_step};
use crate::usb_drives::{default_provider, start_event_watcher, take_power_event, UsbProvider};
use serde::Serialize;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant, SystemTime};

const LOCAL_TICK_MS: u64 = 150;
const SLICE_MS: u64 = 50;
const SLEEP_GAP_SECS: u64 = 4;
const TOUCH_HINT_DURATION_MS: i64 = 14 * 24 * 60 * 60 * 1000;

fn load_or_record_installed_at(data_dir: &std::path::Path, now_ms: i64) -> i64 {
    let path = data_dir.join("installed_at.txt");
    if let Ok(text) = std::fs::read_to_string(&path) {
        if let Ok(value) = text.trim().parse::<i64>() {
            if value > 0 {
                return value;
            }
        }
    }
    let _ = std::fs::create_dir_all(data_dir);
    let _ = std::fs::write(path, now_ms.to_string());
    now_ms
}

pub struct DaemonOptions {
    pub api_url: String,
    pub data_dir: PathBuf,
    pub transport: Arc<dyn Transport>,
    pub system_now: NowFn,
    pub hostname: String,
    pub usb_provider: Box<dyn UsbProvider>,
    pub read_key_file: KeyReader,
    pub long_poll_ms: u64,
    pub on_uninstall: UninstallHook,
}

impl DaemonOptions {
    pub fn new(api_url: &str, data_dir: PathBuf) -> Self {
        Self {
            api_url: api_url.to_string(),
            data_dir,
            transport: Arc::new(UreqTransport::new()),
            system_now: wall_clock(),
            hostname: system_hostname(),
            usb_provider: default_provider(),
            read_key_file: Box::new(|mountpoint| default_read_key_file(mountpoint)),
            on_uninstall: Box::new(crate::uninstall::schedule),
            long_poll_ms: std::env::var("TAHTA_LONG_POLL_MS").ok().and_then(|value| value.parse().ok()).unwrap_or(0),
        }
    }
}

fn system_hostname() -> String {
    let from_env = std::env::var("HOSTNAME").or_else(|_| std::env::var("COMPUTERNAME")).unwrap_or_default();
    if !from_env.trim().is_empty() {
        return from_env.trim().to_string();
    }
    let from_file = std::fs::read_to_string("/etc/hostname").unwrap_or_default();
    if from_file.trim().is_empty() { "tahta".to_string() } else { from_file.trim().to_string() }
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct View {
    pub screen: String,
    pub code: Option<String>,
    pub class_name: String,
    pub online: bool,
    pub notice: Option<String>,
    pub unlocked_until: Option<i64>,
    pub show_touch_hint: bool,
}

pub struct Daemon {
    core: Arc<Core>,
    installed_at: i64,
    running: Arc<AtomicBool>,
    nudge: Arc<AtomicBool>,
    power_event: AtomicBool,
    connection_log: Mutex<ConnectionLog>,
    handles: Mutex<Vec<JoinHandle<()>>>,
}

impl Daemon {
    pub fn new(options: DaemonOptions) -> Self {
        let clock = Clock::new(options.data_dir.join("clock.json"), options.system_now);
        let installed_at = load_or_record_installed_at(&options.data_dir, clock.now());
        let identity_store = IdentityStore::new(&options.data_dir);
        let revoked = identity_store.load_revoked();
        let core = Core {
            rt: Mutex::new(fresh_runtime(revoked)),
            api: BoardApi::new(&options.api_url, options.transport, clock.clone(), options.long_poll_ms),
            clock,
            identity_store,
            events: EventQueue::new(&options.data_dir),
            hostname: options.hostname,
            usb_provider: options.usb_provider,
            read_key: options.read_key_file,
            on_uninstall: options.on_uninstall,
        };
        Self {
            core: Arc::new(core),
            installed_at,
            running: Arc::new(AtomicBool::new(false)),
            nudge: Arc::new(AtomicBool::new(false)),
            power_event: AtomicBool::new(false),
            connection_log: Mutex::new(ConnectionLog::new(&options.data_dir)),
            handles: Mutex::new(Vec::new()),
        }
    }

    pub fn notify_power_event(&self) {
        self.power_event.store(true, Ordering::SeqCst);
    }

    pub fn submit_code(&self, code: &str) -> bool {
        let accepted = crate::code_entry::submit_code(&self.core, code);
        if accepted {
            self.nudge.store(true, Ordering::SeqCst);
        }
        accepted
    }

    pub fn lock(&self) {
        let changed = {
            let mut rt = self.core.runtime();
            if rt.state == State::Unlocked {
                lock_now(&mut rt);
                true
            } else {
                false
            }
        };
        if changed {
            self.nudge.store(true, Ordering::SeqCst);
            self.record_network_result(sync_state_now(&self.core));
        }
    }

    pub fn state(&self) -> State {
        self.core.runtime().state
    }

    pub fn view(&self) -> View {
        let now = self.core.clock.now();
        let rt = self.core.runtime();
        let screen = match rt.state {
            State::Unlocked => "unlocked",
            State::Pairing => "pairing",
            _ => "locked",
        };
        View {
            screen: screen.into(),
            code: rt.pairing.as_ref().map(|pairing| pairing.code.clone()),
            class_name: rt.identity.as_ref().map(|identity| identity.class_name.clone()).unwrap_or_default(),
            online: rt.online,
            notice: rt.notice.as_ref().map(|notice| notice.kind.to_string()),
            unlocked_until: (rt.state == State::Unlocked && rt.unlocked_until < crate::lock::NEVER_MS).then_some(rt.unlocked_until),
            show_touch_hint: now < self.installed_at.saturating_add(TOUCH_HINT_DURATION_MS),
        }
    }

    pub fn boot_step(&self) {
        let mut rt = self.core.runtime();
        rt.state = State::Boot;
        rt.unlocked_at = 0;
        rt.unlocked_until = 0;
        rt.last_tick_mono = None;
        rt.last_tick_wall = None;
        rt.identity = self.core.identity_store.load();
        let paired = rt.identity.as_ref().is_some_and(|identity| identity.is_paired());
        rt.dispatch(if paired { Event::IdentityPresent } else { Event::IdentityMissing });
    }

    pub fn network_step(&self) {
        let state = self.core.runtime().state;
        let outcome = match state {
            State::Boot => {
                self.boot_step();
                Ok(())
            }
            State::Pairing => pairing_step(&self.core),
            _ => poll_step(&self.core),
        };
        self.record_network_result(outcome);
    }

    fn record_network_result(&self, outcome: Result<(), ApiError>) {
        let mut log = self.connection_log.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Err(error) = outcome {
            let mut rt = self.core.runtime();
            rt.online = false;
            rt.failures = rt.failures.saturating_add(1);
            drop(rt);
            log.failed(&error);
        } else if self.core.runtime().online {
            log.recovered();
        }
    }

    pub fn local_step(&self) {
        let before = self.state();
        usb_step(&self.core);
        self.expiry_step();
        if self.state() != before {
            self.nudge.store(true, Ordering::SeqCst);
        }
    }

    fn expiry_step(&self) {
        let core = &self.core;
        core.clock.touch();
        let now = core.clock.now();
        let trusted = core.clock.trusted();
        let power_event = take_power_event() || self.power_event.swap(false, Ordering::SeqCst);
        let running = self.running.load(Ordering::SeqCst);
        let mono_now = Instant::now();
        let wall_now = SystemTime::now();
        let mut rt = core.runtime();
        if rt.notice.as_ref().is_some_and(|notice| now >= notice.until) {
            rt.notice = None;
        }
        if rt.state != State::Unlocked {
            rt.last_tick_mono = None;
            rt.last_tick_wall = None;
            return;
        }
        let gap = Duration::from_secs(SLEEP_GAP_SECS);
        let mono_slept = running && rt.last_tick_mono.is_some_and(|prev| mono_now.saturating_duration_since(prev) >= gap);
        let wall_slept = running && rt.last_tick_wall.is_some_and(|prev| wall_now.duration_since(prev).is_ok_and(|elapsed| elapsed >= gap));
        let config = rt.identity.as_ref().and_then(|identity| identity.config.clone());
        if power_event || mono_slept || wall_slept || now >= rt.unlocked_until || !trusted || should_auto_lock(config.as_ref(), rt.unlocked_at, now) {
            lock_now(&mut rt);
            return;
        }
        rt.last_tick_mono = Some(mono_now);
        rt.last_tick_wall = Some(wall_now);
    }

    fn delay(&self) -> u64 {
        let rt = self.core.runtime();
        let config = rt.identity.as_ref().and_then(|identity| identity.config.clone());
        let recently_locked = rt.locked_since.is_some_and(|at| at.elapsed() < Duration::from_secs(120));
        next_delay_ms(rt.state, rt.failures, config.as_ref(), self.core.clock.now(), self.core.api.wait_ms() > 0 && rt.state == State::Locked, recently_locked)
    }
}

fn sleep_while_running(running: &AtomicBool, nudge: Option<&AtomicBool>, total_ms: u64) {
    let mut waited = 0;
    while waited < total_ms && running.load(Ordering::SeqCst) {
        if nudge.is_some_and(|flag| flag.swap(false, Ordering::SeqCst)) {
            break;
        }
        thread::sleep(Duration::from_millis(SLICE_MS));
        waited += SLICE_MS;
    }
}

impl Daemon {
    pub fn start(self: &Arc<Self>) {
        self.running.store(true, Ordering::SeqCst);
        start_event_watcher();
        self.boot_step();
        let local = Arc::clone(self);
        let network = Arc::clone(self);
        let mut handles = self.handles.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        handles.push(thread::spawn(move || {
            while local.running.load(Ordering::SeqCst) {
                let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                    local.local_step();
                }));
                sleep_while_running(&local.running, None, LOCAL_TICK_MS);
            }
        }));
        handles.push(thread::spawn(move || {
            while network.running.load(Ordering::SeqCst) {
                let mut delay = 1000;
                let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                    network.nudge.store(false, Ordering::SeqCst);
                    let before = network.state();
                    network.network_step();
                    delay = if network.state() == before { network.delay() } else { 0 };
                }));
                sleep_while_running(&network.running, Some(&network.nudge), delay);
            }
        }));
    }

    pub fn stop(&self) {
        self.running.store(false, Ordering::SeqCst);
        let handles: Vec<_> = self.handles.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).drain(..).collect();
        for handle in handles {
            let _ = handle.join();
        }
    }
}
