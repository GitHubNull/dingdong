//! 配对状态机与判定逻辑（纯逻辑，便于单测）。

use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use rand::Rng;

/// 单个配对码允许的最大错误次数。
pub(super) const MAX_ATTEMPTS: u32 = 5;
pub(super) const DEVICE_NAME_MAX_CHARS: usize = 48;

#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct PairedDevice {
    pub(super) name: String,
    pub(super) at_ms: i64,
}

#[derive(Debug)]
pub(super) struct PairState {
    pub(super) code: String,
    pub(super) expires_at: Instant,
    pub(super) expires_at_ms: i64,
    pub(super) failures: u32,
    pub(super) paired: Option<PairedDevice>,
    pub(super) stopped: bool,
}

impl PairState {
    pub(super) fn new(code: String, ttl: Duration) -> Self {
        let ttl_ms = ttl.as_millis() as i64;
        Self {
            code,
            expires_at: Instant::now() + ttl,
            expires_at_ms: now_unix_ms() + ttl_ms,
            failures: 0,
            paired: None,
            stopped: false,
        }
    }

    pub(super) fn is_locked(&self) -> bool {
        self.failures >= MAX_ATTEMPTS
    }

    pub(super) fn is_expired(&self) -> bool {
        Instant::now() >= self.expires_at
    }

    pub(super) fn is_advertisable(&self) -> bool {
        !self.stopped && !self.is_locked() && !self.is_expired() && self.paired.is_none()
    }
}

pub(super) fn now_unix_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or(0)
}

pub(super) fn generate_code<R: Rng + ?Sized>(rng: &mut R) -> String {
    format!("{:06}", rng.gen_range(0..1_000_000u32))
}

pub(super) fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    if left.len() != right.len() {
        return false;
    }
    let mut diff = 0u8;
    for (a, b) in left.iter().zip(right.iter()) {
        diff |= a ^ b;
    }
    diff == 0
}

pub(super) fn sanitize_device_name(raw: &str) -> String {
    let cleaned: String = raw
        .chars()
        .filter(|ch| !ch.is_control())
        .collect::<String>()
        .trim()
        .chars()
        .take(DEVICE_NAME_MAX_CHARS)
        .collect();
    if cleaned.is_empty() {
        "移动设备".to_string()
    } else {
        cleaned
    }
}

pub(super) enum Decision {
    Paired { device: String },
    Invalid { remaining: u32 },
    Locked,
    Expired,
    AlreadyPaired,
}

pub(super) fn attempt(state: &mut PairState, code: &str, device: &str) -> Decision {
    if state.paired.is_some() {
        return Decision::AlreadyPaired;
    }
    if state.is_locked() {
        return Decision::Locked;
    }
    if state.stopped || state.is_expired() {
        return Decision::Expired;
    }
    if constant_time_eq(state.code.as_bytes(), code.trim().as_bytes()) {
        let device = sanitize_device_name(device);
        state.paired = Some(PairedDevice {
            name: device.clone(),
            at_ms: now_unix_ms(),
        });
        Decision::Paired { device }
    } else {
        state.failures += 1;
        if state.is_locked() {
            Decision::Locked
        } else {
            Decision::Invalid {
                remaining: MAX_ATTEMPTS.saturating_sub(state.failures),
            }
        }
    }
}
