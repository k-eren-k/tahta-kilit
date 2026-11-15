use crate::machine::State;
use crate::schedule::in_school_hours;
use tahta_common::BoardConfig;

const HELD_MS: u64 = 150;
const PAIRING_MS: u64 = 4000;
const LOCKED_ACTIVE_MS: u64 = 3000;
const LOCKED_SCHOOL_MS: u64 = 8000;
const LOCKED_IDLE_MS: u64 = 60_000;
const UNLOCKED_MS: u64 = 30_000;
const BACKOFF_BASE_MS: u64 = 2000;
const BACKOFF_MAX_MS: u64 = 60_000;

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

pub fn next_delay_ms(state: State, failures: u32, config: Option<&BoardConfig>, now_ms: i64, long_poll: bool, recently_locked: bool) -> u64 {
    if failures > 0 {
        return backoff(failures);
    }
    let school = in_school_hours(config, now_ms);
    match state {
        State::Pairing | State::Boot => PAIRING_MS,
        State::Unlocked => UNLOCKED_MS,
        State::Locked if long_poll => HELD_MS,
        State::Locked if recently_locked && school => LOCKED_ACTIVE_MS,
        State::Locked if school => LOCKED_SCHOOL_MS,
        State::Locked => LOCKED_IDLE_MS,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tahta_common::SchoolHours;

    fn sample_config() -> BoardConfig {
        BoardConfig {
            class_name: "9-A".into(),
            school_hours: SchoolHours {
                start: "00:00".into(),
                end: "23:59".into(),
                days: vec![0, 1, 2, 3, 4, 5, 6],
            },
            auto_lock_at: Some("17:00".into()),
            signing_keys: vec![],
            update: None,
        }
    }

    #[test]
    fn respects_vercel_safe_polling_intervals_and_monthly_budget() {
        let cfg = sample_config();
        let now = 1_760_000_000_000;
        assert_eq!(next_delay_ms(State::Locked, 0, Some(&cfg), now, false, true), 3000);
        assert_eq!(next_delay_ms(State::Locked, 0, Some(&cfg), now, false, false), 8000);
        assert_eq!(next_delay_ms(State::Unlocked, 0, Some(&cfg), now, false, false), 30_000);
        assert_eq!(next_delay_ms(State::Locked, 0, None, now, false, false), 60_000);

        let unlocked_per_day = (6 * 3600 + 1800) * 1000 / UNLOCKED_MS;
        let locked_active_per_day = (20 * 60) * 1000 / LOCKED_ACTIVE_MS;
        let locked_school_per_day = (70 * 60) * 1000 / LOCKED_SCHOOL_MS;
        let board_per_day = unlocked_per_day + locked_active_per_day + locked_school_per_day;
        let twenty_five_boards_monthly = board_per_day * 22 * 25;
        assert!(twenty_five_boards_monthly < 1_000_000);
    }
}
