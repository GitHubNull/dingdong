//! 实时轨迹门控：开关 + 全局节流 + 单调运行序号与丢弃计数。
//! 关闭时一次 atomic load 即返回（零序列化零事件）。

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

const THROTTLE_INTERVAL: Duration = Duration::from_millis(250);

#[derive(Default)]
pub struct TraceGate {
    enabled: AtomicBool,
    last_emit: Mutex<Option<Instant>>,
    run_seq: AtomicU64,
    dropped_runs: AtomicU64,
}

impl TraceGate {
    pub fn enabled(&self) -> bool {
        self.enabled.load(Ordering::Relaxed)
    }

    pub fn set_enabled(&self, enabled: bool) {
        self.enabled.store(enabled, Ordering::Relaxed);
        if !enabled {
            if let Ok(mut last) = self.last_emit.lock() {
                *last = None;
            }
        }
    }

    pub fn dropped_runs(&self) -> u64 {
        self.dropped_runs.load(Ordering::Relaxed)
    }

    /// 是否允许本次发射：未启用返回 None；距上次不足 250ms 计入丢弃返回 None；
    /// 通过时分配单调 runSeq。
    pub fn try_acquire(&self) -> Option<u64> {
        if !self.enabled() {
            return None;
        }
        let now = Instant::now();
        {
            let mut last = self.last_emit.lock().ok()?;
            if let Some(previous) = *last {
                if now.duration_since(previous) < THROTTLE_INTERVAL {
                    self.dropped_runs.fetch_add(1, Ordering::Relaxed);
                    return None;
                }
            }
            *last = Some(now);
        }
        Some(self.run_seq.fetch_add(1, Ordering::Relaxed) + 1)
    }
}

#[cfg(test)]
#[path = "trace_tests.rs"]
mod tests;
