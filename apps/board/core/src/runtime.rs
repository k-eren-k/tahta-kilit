use crate::api::BoardApi;
use crate::clock::Clock;
use crate::events::EventQueue;
use crate::Diagnostics;
use crate::identity::{Identity, IdentityStore};
use crate::machine::{transition, Event, State};
use crate::usb_drives::UsbProvider;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};
use std::time::{Instant, SystemTime};

pub type UninstallHook = Box<dyn Fn() + Send + Sync>;
pub type KeyReader = Box<dyn Fn(&str) -> Option<String> + Send + Sync>;

pub struct Pairing {
    pub id: String,
    pub code: String,
}

pub struct Notice {
    pub kind: &'static str,
    pub until: i64,
}

#[derive(Default)]
pub struct UsbState {
    pub processed: HashSet<String>,
    pub failures: u32,
    pub blocked_until: i64,
}

pub struct Runtime {
    pub state: State,
    pub identity: Option<Identity>,
    pub pairing: Option<Pairing>,
    pub unlocked_at: i64,
    pub unlocked_until: i64,
    pub online: bool,
    pub failures: u32,
    pub notice: Option<Notice>,
    pub revoked: HashSet<String>,
    pub revocations_ready: bool,
    pub seen_jtis: HashSet<String>,
    pub usb: UsbState,
    pub last_tick_mono: Option<Instant>,
    pub last_tick_wall: Option<SystemTime>,
    pub locked_since: Option<Instant>,
    pub window_status: Option<(&'static str, bool, Instant)>,
}

impl Runtime {
    pub fn dispatch(&mut self, event: Event) {
        let next = transition(self.state, event);
        if next == State::Locked && self.state != State::Locked {
            self.locked_since = Some(Instant::now());
        }
        self.state = next;
    }
}

pub struct Core {
    pub rt: Mutex<Runtime>,
    pub clock: Clock,
    pub api: BoardApi,
    pub identity_store: IdentityStore,
    pub events: EventQueue,
    pub diagnostics: std::sync::Arc<Diagnostics>,
    pub receipts: Mutex<Option<HashMap<String, crate::command::Receipt>>>,
    pub data_dir: PathBuf,
    pub(crate) updater: std::sync::Arc<crate::update::Updater>,
    pub hostname: String,
    pub usb_provider: Box<dyn UsbProvider>,
    pub read_key: KeyReader,
    pub on_uninstall: UninstallHook,
}

impl Core {
    pub fn runtime(&self) -> MutexGuard<'_, Runtime> {
        self.rt.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

pub fn fresh_runtime(revoked: HashSet<String>, revocations_ready: bool) -> Runtime {
    Runtime {
        state: State::Boot,
        identity: None,
        pairing: None,
        unlocked_at: 0,
        unlocked_until: 0,
        online: false,
        failures: 0,
        notice: None,
        revoked,
        revocations_ready,
        seen_jtis: HashSet::new(),
        usb: UsbState::default(),
        last_tick_mono: None,
        last_tick_wall: None,
        locked_since: Some(Instant::now()),
        window_status: None,
    }
}
