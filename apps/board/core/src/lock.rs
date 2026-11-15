use crate::clock::Clock;
use crate::machine::Event;
use crate::runtime::{Notice, Runtime};
use std::time::{Instant, SystemTime};

pub const NEVER_MS: i64 = 4_102_444_800_000;
const NOTICE_MS: i64 = 6000;

pub fn unlock_open(rt: &mut Runtime, clock: &Clock) {
    rt.unlocked_at = clock.now();
    rt.unlocked_until = NEVER_MS;
    rt.last_tick_mono = Some(Instant::now());
    rt.last_tick_wall = Some(SystemTime::now());
    rt.dispatch(Event::Unlock);
}

pub fn lock_now(rt: &mut Runtime) {
    rt.unlocked_at = 0;
    rt.unlocked_until = 0;
    rt.last_tick_mono = None;
    rt.last_tick_wall = None;
    rt.dispatch(Event::Lock);
}

pub fn set_notice(rt: &mut Runtime, clock: &Clock, kind: &'static str) {
    rt.notice = Some(Notice { kind, until: clock.now() + NOTICE_MS });
}
