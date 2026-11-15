use chrono::{DateTime, Datelike, Local, TimeZone, Timelike};
use tahta_common::BoardConfig;

fn minutes_of(clock_text: &str) -> u32 {
    let mut parts = clock_text.split(':').map(|part| part.parse::<u32>().unwrap_or(0));
    parts.next().unwrap_or(0) * 60 + parts.next().unwrap_or(0)
}

fn local(now_ms: i64) -> Option<DateTime<Local>> {
    Local.timestamp_millis_opt(now_ms).single()
}

pub fn in_school_hours(config: Option<&BoardConfig>, now_ms: i64) -> bool {
    let (Some(config), Some(date)) = (config, local(now_ms)) else {
        return false;
    };
    let weekday = date.weekday().num_days_from_sunday() as u8;
    if !config.school_hours.days.contains(&weekday) {
        return false;
    }
    let current = date.hour() * 60 + date.minute();
    current >= minutes_of(&config.school_hours.start) && current < minutes_of(&config.school_hours.end)
}

pub fn should_auto_lock(config: Option<&BoardConfig>, unlocked_at_ms: i64, now_ms: i64) -> bool {
    let Some(config) = config else {
        return false;
    };
    let Some(auto_lock_at) = config.auto_lock_at.as_deref() else {
        return false;
    };
    if auto_lock_at.is_empty() {
        return false;
    }
    let Some(start) = local(unlocked_at_ms) else {
        return false;
    };
    let minutes = minutes_of(auto_lock_at);
    let limit = start
        .with_hour(minutes / 60)
        .and_then(|date| date.with_minute(minutes % 60))
        .and_then(|date| date.with_second(0))
        .and_then(|date| date.with_nanosecond(0));
    match limit {
        Some(limit) => unlocked_at_ms < limit.timestamp_millis() && now_ms >= limit.timestamp_millis(),
        None => false,
    }
}
