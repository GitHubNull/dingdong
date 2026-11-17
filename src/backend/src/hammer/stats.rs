//! 单次并发测试运行的统计聚合（total/success/failed/耗时分布/RPS）。

use std::time::Duration;

use super::engine::EngineResult;

#[derive(Default)]
pub(super) struct RunStats {
    total: u64,
    success: u64,
    failed: u64,
    sum_ms: u64,
    max_ms: u64,
    min_ms: u64,
}

impl RunStats {
    pub(super) fn new() -> Self {
        Self {
            min_ms: u64::MAX,
            ..Self::default()
        }
    }

    pub(super) fn on_error(&mut self) {
        self.total += 1;
        self.failed += 1;
    }

    pub(super) fn on_result(&mut self, row: &EngineResult) {
        self.total += 1;
        if row.error.is_some() || row.status >= 400 {
            self.failed += 1;
        } else if (200..400).contains(&row.status) {
            self.success += 1;
        }
        self.sum_ms += row.duration_ms;
        self.max_ms = self.max_ms.max(row.duration_ms);
        self.min_ms = self.min_ms.min(row.duration_ms);
    }

    pub(super) fn summary(&self, elapsed: Duration) -> serde_json::Value {
        let avg_ms = self.sum_ms.checked_div(self.total).unwrap_or(0);
        let rps = if elapsed.is_zero() {
            0.0
        } else {
            self.total as f64 / elapsed.as_secs_f64()
        };
        serde_json::json!({
            "total": self.total,
            "success": self.success,
            "failed": self.failed,
            "avgMs": avg_ms,
            "maxMs": if self.min_ms == u64::MAX { 0 } else { self.max_ms },
            "minMs": if self.min_ms == u64::MAX { 0 } else { self.min_ms },
            "durationMs": elapsed.as_millis() as u64,
            "rps": (rps * 100.0).round() / 100.0,
        })
    }
}
