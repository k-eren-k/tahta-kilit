use crate::machine::State;
use crate::schedule::in_school_hours;
use tahta_common::BoardConfig;

const HELD_MS: u64 = 150;
const PAIRING_MS: u64 = 2000;
const LOCKED_SCHOOL_MS: u64 = 3500;
const LOCKED_IDLE_MS: u64 = 4500;
const UNLOCKED_MS: u64 = 20_000;
const BACKOFF_BASE_MS: u64 = 1000;
const BACKOFF_MAX_MS: u64 = 12_000;

fn jitter_fraction() -> f64 {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|elapsed| elapsed.subsec_nanos())
        .unwrap_or(0);
    (nanos % 1000) as f64 / 1000.0
}

fn backoff(failures: u32) -> u64 {
    let base = BACKOFF_MAX_MS.min(BACKOFF_BASE_MS.saturating_mul(1u64 << failures.min(10)));
    base + (base as f64 * 0.2 * jitter_fraction()) as u64
}

pub fn long_poll_allowed(state: State, _config: Option<&BoardConfig>, _now_ms: i64) -> bool {
    state == State::Locked
}

pub fn next_delay_ms(state: State, failures: u32, config: Option<&BoardConfig>, now_ms: i64, long_poll: bool) -> u64 {
    if failures > 0 {
        return backoff(failures);
    }
    let school = in_school_hours(config, now_ms);
    match state {
        State::Pairing | State::Boot => PAIRING_MS,
        State::Unlocked => UNLOCKED_MS,
        State::Locked if long_poll => HELD_MS,
        State::Locked if school => LOCKED_SCHOOL_MS,
        State::Locked => LOCKED_IDLE_MS,
    }
}
