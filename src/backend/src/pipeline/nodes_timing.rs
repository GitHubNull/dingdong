//! 时序节点：delay 延迟 / trigger 触发器 / timeRange 本地时间窗口路由。

use std::time::Duration;

use chrono::{Datelike, Timelike};
use serde_json::Value;

use super::context::ExecContext;
use super::engine_types::{NodeResult, SeqBatch, SeqItem};
use super::model::{param_str, Node};
use super::ports::HookMessage;
use super::values::snapshot_vars;

const MAX_DELAY_MS: u64 = 5_000;
const MAX_TOTAL_DELAY_MS: u64 = 10_000;
const MAX_TRIGGER_BUDGET_MS: u64 = 5_000;
const MAX_TRIGGER_COUNT: u64 = 100;
const MAX_TRIGGER_FRAMES: usize = 1_000;

fn param_u64(node: &Node, key: &str, default: u64) -> u64 {
    node.params
        .get(key)
        .and_then(serde_json::Value::as_u64)
        .unwrap_or_else(|| {
            param_str(&node.params, key)
                .trim()
                .parse()
                .unwrap_or(default)
        })
}

fn delay_ms(node: &Node) -> Result<u64, String> {
    let ms = param_u64(node, "ms", 0);
    if ms > MAX_DELAY_MS {
        return Err(format!("延迟超过上限 {MAX_DELAY_MS} 毫秒"));
    }
    Ok(ms)
}

pub async fn delay_main(
    node: &Node,
    _message: &mut HookMessage,
    _ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let ms = delay_ms(node)?;
    if ms > 0 {
        tokio::time::sleep(Duration::from_millis(ms)).await;
    }
    Ok(NodeResult::main(false))
}

pub async fn delay_seq(
    node: &Node,
    batch: &mut SeqBatch,
    _ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let ms = delay_ms(node)?;
    let frames_in = batch.frames();
    let total = ms.saturating_mul(frames_in as u64);
    if total > MAX_TOTAL_DELAY_MS {
        return Err(format!(
            "延迟总预算超过 {} 秒（{frames_in} 帧 × {ms} 毫秒）",
            MAX_TOTAL_DELAY_MS / 1000
        ));
    }
    for _ in 0..frames_in {
        if ms > 0 {
            tokio::time::sleep(Duration::from_millis(ms)).await;
        }
    }
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![(0, std::mem::take(batch))],
        frames_in,
        frames_out: frames_in,
        dropped: 0,
    })
}

struct TriggerPlan {
    count: u64,
    interval_ms: u64,
    initial_delay_ms: u64,
}

fn parse_trigger(node: &Node) -> Result<TriggerPlan, String> {
    let count = param_u64(node, "count", 1);
    if count == 0 || count > MAX_TRIGGER_COUNT {
        return Err(format!("触发份数须在 1..{MAX_TRIGGER_COUNT} 之间"));
    }
    let plan = TriggerPlan {
        count,
        interval_ms: param_u64(node, "intervalMs", 0),
        initial_delay_ms: param_u64(node, "initialDelayMs", 0),
    };
    let budget = plan.initial_delay_ms.saturating_add(
        plan.interval_ms
            .saturating_mul(plan.count.saturating_sub(1)),
    );
    if budget > MAX_TRIGGER_BUDGET_MS {
        return Err(format!(
            "触发时间预算超过 {} 毫秒（initialDelay + (count-1) × interval）",
            MAX_TRIGGER_BUDGET_MS
        ));
    }
    Ok(plan)
}

/// 生成副本帧：克隆报文并注入 seq.index / seq.count 变量。
fn trigger_copies(
    plan: &TriggerPlan,
    message: &HookMessage,
    base_vars: std::collections::BTreeMap<String, String>,
) -> SeqBatch {
    let items = (0..plan.count)
        .map(|index| {
            let mut vars = base_vars.clone();
            vars.insert("seq.index".to_string(), index.to_string());
            vars.insert("seq.count".to_string(), plan.count.to_string());
            SeqItem {
                message: message.clone(),
                vars,
            }
        })
        .collect();
    SeqBatch { items }
}

async fn trigger_sleep(plan: &TriggerPlan) {
    if plan.initial_delay_ms > 0 {
        tokio::time::sleep(Duration::from_millis(plan.initial_delay_ms)).await;
    }
    if plan.interval_ms > 0 && plan.count > 1 {
        let total = plan.interval_ms * (plan.count - 1);
        tokio::time::sleep(Duration::from_millis(total)).await;
    }
}

pub async fn trigger_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let plan = parse_trigger(node)?;
    trigger_sleep(&plan).await;
    let copies = trigger_copies(&plan, message, snapshot_vars(ctx));
    let frames_out = 1 + copies.frames();
    Ok(NodeResult {
        changed: false,
        main_ports: vec![0],
        seq_ports: vec![(1, copies)],
        frames_in: 1,
        frames_out,
        dropped: 0,
    })
}

pub async fn trigger_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let plan = parse_trigger(node)?;
    let frames_in = batch.frames();
    let total_copies = frames_in.saturating_mul(plan.count as usize);
    if total_copies > MAX_TRIGGER_FRAMES {
        return Err(format!(
            "触发总帧数超过上限 {MAX_TRIGGER_FRAMES}（{frames_in} 帧 × {} 份）",
            plan.count
        ));
    }
    trigger_sleep(&plan).await;
    let _ = ctx;
    let mut all_copies: Vec<SeqItem> = Vec::with_capacity(total_copies);
    let originals = std::mem::take(&mut batch.items);
    for item in &originals {
        let copies = trigger_copies(&plan, &item.message, item.vars.clone());
        all_copies.extend(copies.items);
    }
    let frames_out = frames_in + all_copies.len();
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![
            (0, SeqBatch { items: originals }),
            (1, SeqBatch { items: all_copies }),
        ],
        frames_in,
        frames_out,
        dropped: 0,
    })
}

// ---------- timeRange ----------

const MAX_WINDOWS: usize = 8;

struct TimeWindow {
    /// None = 每天；Some(mask) 的 bit 1..=7 对应周一..周日。
    days: Option<u8>,
    start_min: u16,
    end_min: u16,
}

struct TimeRangePlan {
    windows: Vec<TimeWindow>,
}

fn parse_weekday(raw: &str) -> Result<u8, String> {
    let day: u8 = raw
        .trim()
        .parse()
        .map_err(|_| format!("时间窗口星期须为 1..7: {raw}"))?;
    if !(1..=7).contains(&day) {
        return Err(format!("时间窗口星期须为 1..7: {raw}"));
    }
    Ok(day)
}

fn parse_days(raw: &str) -> Result<Option<u8>, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    let mut mask = 0u8;
    for part in trimmed.split(',') {
        let part = part.trim();
        if let Some((lo, hi)) = part.split_once('-') {
            let lo = parse_weekday(lo)?;
            let hi = parse_weekday(hi)?;
            if lo > hi {
                return Err(format!("时间窗口星期区间起点大于终点: {part}"));
            }
            for day in lo..=hi {
                mask |= 1 << day;
            }
        } else {
            mask |= 1 << parse_weekday(part)?;
        }
    }
    Ok(Some(mask))
}

fn parse_hhmm(raw: &str) -> Result<u16, String> {
    let trimmed = raw.trim();
    let invalid = || format!("时间窗口须为 HH:MM（00:00..23:59）: {raw}");
    let Some((hour, minute)) = trimmed.split_once(':') else {
        return Err(invalid());
    };
    if hour.len() != 2
        || minute.len() != 2
        || !hour.bytes().all(|b| b.is_ascii_digit())
        || !minute.bytes().all(|b| b.is_ascii_digit())
    {
        return Err(invalid());
    }
    let h: u16 = hour.parse().map_err(|_| invalid())?;
    let m: u16 = minute.parse().map_err(|_| invalid())?;
    if h > 23 || m > 59 {
        return Err(invalid());
    }
    Ok(h * 60 + m)
}

impl TimeRangePlan {
    fn parse(node: &Node) -> Result<Self, String> {
        let windows = node
            .params
            .get("windows")
            .and_then(Value::as_array)
            .ok_or_else(|| "时间窗口节点缺少 windows".to_string())?;
        if windows.is_empty() || windows.len() > MAX_WINDOWS {
            return Err(format!("时间窗口 windows 须为 1..{MAX_WINDOWS} 条"));
        }
        let windows = windows
            .iter()
            .map(|window| {
                let object = window
                    .as_object()
                    .ok_or_else(|| "时间窗口条目须为对象".to_string())?;
                let days = parse_days(&super::model::param_str(object, "days"))?;
                let start_min = parse_hhmm(&super::model::param_str(object, "start"))?;
                let end_min = parse_hhmm(&super::model::param_str(object, "end"))?;
                Ok(TimeWindow {
                    days,
                    start_min,
                    end_min,
                })
            })
            .collect::<Result<Vec<_>, String>>()?;
        Ok(Self { windows })
    }

    /// weekday 为 ISO 星期（1=周一..7=周日），minute 为当日分钟数（0..1439）。
    fn port_at(&self, weekday: u8, minute: u16) -> u32 {
        let matches =
            |day: u8, window: &TimeWindow| window.days.map_or(true, |mask| mask & (1 << day) != 0);
        let yesterday = if weekday == 1 { 7 } else { weekday - 1 };
        let inside = self.windows.iter().any(|window| {
            if window.start_min < window.end_min {
                matches(weekday, window) && window.start_min <= minute && minute < window.end_min
            } else {
                // end <= start 视为跨午夜窗口（start == end 为自 start 起的 24 小时窗口）。
                (matches(weekday, window) && minute >= window.start_min)
                    || (matches(yesterday, window) && minute < window.end_min)
            }
        });
        if inside {
            0
        } else {
            1
        }
    }

    fn now_port(&self) -> u32 {
        let now = chrono::Local::now();
        self.port_at(
            now.weekday().number_from_monday() as u8,
            now.hour() as u16 * 60 + now.minute() as u16,
        )
    }
}

pub fn time_range_main(
    node: &Node,
    _message: &mut HookMessage,
    _ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let port = TimeRangePlan::parse(node)?.now_port();
    Ok(NodeResult {
        changed: false,
        main_ports: vec![port],
        seq_ports: Vec::new(),
        frames_in: 1,
        frames_out: 1,
        dropped: 0,
    })
}

pub fn time_range_seq(
    node: &Node,
    batch: &mut SeqBatch,
    _ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let plan = TimeRangePlan::parse(node)?;
    let port = plan.now_port();
    let frames = batch.frames();
    let items = std::mem::take(&mut batch.items);
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![(port, SeqBatch { items })],
        frames_in: frames,
        frames_out: frames,
        dropped: 0,
    })
}

#[cfg(test)]
#[path = "nodes_timing_tests.rs"]
mod tests;
