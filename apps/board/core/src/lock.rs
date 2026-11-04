use crate::clock::Clock;
use crate::machine::Event;
use crate::runtime::{Notice, Runtime};

const MAX_UNLOCK_MINUTES: i64 = 720;
const NOTICE_MS: i64 = 6000;

pub fn unlock_for(rt: &mut Runtime, clock: &Clock, minutes: i64) {
    let now = clock.now();
    let bounded = minutes.clamp(1, MAX_UNLOCK_MINUTES);
    rt.unlocked_at = now;
    rt.unlocked_until = now + bounded * 60_000;
    rt.dispatch(Event::Unlock);
}

pub fn unlock_indefinitely(rt: &mut Runtime, clock: &Clock) {
    rt.unlocked_at = clock.now();
    rt.unlocked_until = 0;
    rt.dispatch(Event::Unlock);
}

pub fn lock_now(rt: &mut Runtime) {
    rt.unlocked_at = 0;
    rt.unlocked_until = 0;
    rt.dispatch(Event::Lock);
}

pub fn set_notice(rt: &mut Runtime, clock: &Clock, kind: &'static str) {
    rt.notice = Some(Notice { kind, until: clock.now() + NOTICE_MS });
}
