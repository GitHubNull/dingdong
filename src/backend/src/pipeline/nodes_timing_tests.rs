use std::collections::BTreeMap;
use std::time::Instant;

use serde_json::json;

use super::super::context::ExecContext;
use super::super::engine_types::{SeqBatch, SeqItem};
use super::super::model::{Node, NodeKind};
use super::super::ports::HookMessage;
use super::*;

fn mk(kind: NodeKind, params: serde_json::Value) -> Node {
    Node {
        id: "n1".to_string(),
        kind,
        name: "测试".to_string(),
        enabled: true,
        params: params.as_object().cloned().unwrap_or_default(),
        position: None,
        comment: String::new(),
    }
}

fn request(body: &str) -> HookMessage {
    HookMessage::request(
        "POST",
        "http://a.test/",
        BTreeMap::new(),
        body.as_bytes().to_vec(),
    )
}

fn batch(bodies: &[&str]) -> SeqBatch {
    SeqBatch {
        items: bodies
            .iter()
            .map(|body| SeqItem {
                message: request(body),
                vars: BTreeMap::new(),
            })
            .collect(),
    }
}

// ---------- delay ----------

#[tokio::test]
async fn delay_main_sleeps_and_passes_through() {
    let node = mk(NodeKind::Delay, json!({"ms": 30}));
    let mut message = request("abc");
    let mut ctx = ExecContext::new();
    let started = Instant::now();
    let result = delay_main(&node, &mut message, &mut ctx).await.unwrap();
    assert!(started.elapsed().as_millis() >= 25);
    assert!(!result.changed);
    assert_eq!(result.main_ports, vec![0]);
    assert_eq!(message.body, b"abc");
}

#[tokio::test]
async fn delay_rejects_over_limit_and_seq_budget() {
    let node = mk(NodeKind::Delay, json!({"ms": 5001}));
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    assert!(delay_main(&node, &mut message, &mut ctx).await.is_err());

    // 3 帧 × 4000 毫秒 > 10 秒总预算。
    let node = mk(NodeKind::Delay, json!({"ms": 4000}));
    let mut seq = batch(&["a", "b", "c"]);
    assert!(delay_seq(&node, &mut seq, &mut ctx).await.is_err());

    // 预算内放行。
    let node = mk(NodeKind::Delay, json!({"ms": 5}));
    let result = delay_seq(&node, &mut seq, &mut ctx).await.unwrap();
    assert_eq!(result.frames_out, 3);
    assert_eq!(result.seq_ports[0].0, 0);
}

// ---------- trigger ----------

#[tokio::test]
async fn trigger_main_emits_original_plus_copies() {
    let node = mk(
        NodeKind::Trigger,
        json!({"count": 3, "intervalMs": 0, "initialDelayMs": 0}),
    );
    let mut message = request("seed");
    let mut ctx = ExecContext::new();
    ctx.set("env", "prod");
    let result = trigger_main(&node, &mut message, &mut ctx).await.unwrap();
    assert_eq!(result.main_ports, vec![0]);
    assert_eq!(result.frames_out, 4);
    let (port, copies) = &result.seq_ports[0];
    assert_eq!(*port, 1);
    assert_eq!(copies.frames(), 3);
    for (index, item) in copies.items.iter().enumerate() {
        assert_eq!(item.message.body, b"seed");
        assert_eq!(
            item.vars.get("seq.index").map(String::as_str),
            Some(index.to_string().as_str())
        );
        assert_eq!(item.vars.get("seq.count").map(String::as_str), Some("3"));
        assert_eq!(item.vars.get("env").map(String::as_str), Some("prod"));
    }
}

#[tokio::test]
async fn trigger_rejects_bad_count_and_budget() {
    let node = mk(NodeKind::Trigger, json!({"count": 0}));
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    assert!(trigger_main(&node, &mut message, &mut ctx).await.is_err());

    let node = mk(NodeKind::Trigger, json!({"count": 101}));
    assert!(trigger_main(&node, &mut message, &mut ctx).await.is_err());

    // initialDelay + (count-1)*interval > 5000。
    let node = mk(
        NodeKind::Trigger,
        json!({"count": 10, "intervalMs": 600, "initialDelayMs": 0}),
    );
    assert!(trigger_main(&node, &mut message, &mut ctx).await.is_err());
}

#[tokio::test]
async fn trigger_seq_duplicates_each_frame() {
    let node = mk(NodeKind::Trigger, json!({"count": 2}));
    let mut seq = batch(&["a", "b"]);
    seq.items[0]
        .vars
        .insert("tag".to_string(), "first".to_string());
    let mut ctx = ExecContext::new();
    let result = trigger_seq(&node, &mut seq, &mut ctx).await.unwrap();
    assert_eq!(result.seq_ports.len(), 2);
    assert_eq!(result.seq_ports[0].1.frames(), 2); // 原帧
    assert_eq!(result.seq_ports[1].1.frames(), 4); // 每帧 2 份
    assert_eq!(
        result.seq_ports[1].1.items[0]
            .vars
            .get("tag")
            .map(String::as_str),
        Some("first")
    );
}

// ---------- timeRange ----------

fn tr_plan(params: serde_json::Value) -> TimeRangePlan {
    TimeRangePlan::parse(&mk(NodeKind::TimeRange, params)).unwrap()
}

#[test]
fn time_range_same_day_window_boundaries() {
    let p = tr_plan(json!({"windows": [{"days": "1-5", "start": "09:00", "end": "18:00"}]}));
    assert_eq!(p.port_at(1, 9 * 60), 0);
    assert_eq!(p.port_at(5, 17 * 60 + 59), 0);
    assert_eq!(p.port_at(5, 18 * 60), 1);
    assert_eq!(p.port_at(1, 8 * 60 + 59), 1);
    assert_eq!(p.port_at(6, 12 * 60), 1);
}

#[test]
fn time_range_overnight_window_follows_start_day() {
    // 周五（5）22:00 到周六（6）06:00。
    let p = tr_plan(json!({"windows": [{"days": "5", "start": "22:00", "end": "06:00"}]}));
    assert_eq!(p.port_at(5, 21 * 60 + 59), 1);
    assert_eq!(p.port_at(5, 22 * 60), 0);
    assert_eq!(p.port_at(6, 2 * 60), 0);
    assert_eq!(p.port_at(6, 6 * 60), 1);
    assert_eq!(p.port_at(6, 23 * 60), 1);
    assert_eq!(p.port_at(7, 2 * 60), 1);

    // 仅周六（6）开启时，周六凌晨属于周五窗口 → 窗口外。
    let saturday_only =
        tr_plan(json!({"windows": [{"days": "6", "start": "22:00", "end": "06:00"}]}));
    assert_eq!(saturday_only.port_at(6, 2 * 60), 1);
    assert_eq!(saturday_only.port_at(7, 2 * 60), 0);
}

#[test]
fn time_range_equal_start_end_is_24h_and_empty_days_means_daily() {
    let p = tr_plan(json!({"windows": [{"days": "", "start": "09:00", "end": "09:00"}]}));
    for weekday in 1..=7 {
        assert_eq!(p.port_at(weekday, 9 * 60), 0);
        assert_eq!(p.port_at(weekday, 23 * 60), 0);
    }
    assert_eq!(p.port_at(3, 2 * 60), 0);
    assert_eq!(p.port_at(3, 9 * 60 - 1), 0);
}

#[test]
fn time_range_rejects_invalid_windows() {
    let mut ctx = ExecContext::new();
    let mut message = request("x");
    for params in [
        json!({"windows": []}),
        json!({"windows": [{"days": "0", "start": "09:00", "end": "18:00"}]}),
        json!({"windows": [{"days": "5-2", "start": "09:00", "end": "18:00"}]}),
        json!({"windows": [{"days": "", "start": "9:00", "end": "18:00"}]}),
        json!({"windows": [{"days": "", "start": "24:00", "end": "18:00"}]}),
        json!({"windows": [{"days": "", "start": "09:00", "end": "12:60"}]}),
    ] {
        let node = mk(NodeKind::TimeRange, params);
        assert!(time_range_main(&node, &mut message, &mut ctx).is_err());
    }
}

#[tokio::test]
async fn time_range_main_seq_and_engine_dispatch() {
    let node = mk(
        NodeKind::TimeRange,
        json!({"windows": [{"days": "", "start": "00:00", "end": "00:00"}]}),
    );
    let mut message = request("x");
    let mut ctx = ExecContext::new();
    let result = time_range_main(&node, &mut message, &mut ctx).unwrap();
    assert_eq!(result.main_ports, vec![0]);

    let mut seq = batch(&["a", "b"]);
    let result = time_range_seq(&node, &mut seq, &mut ctx).unwrap();
    assert_eq!(result.seq_ports[0].0, 0);
    assert_eq!(result.seq_ports[0].1.frames(), 2);

    // 经引擎 Main 分发，确保不再落入「尚未接入执行」。
    let graph: super::super::model::Graph = serde_json::from_value(json!({
        "id": "g-tr",
        "name": "time-gate",
        "hook": "preSend",
        "direction": "request",
        "enabled": true,
        "nodes": [
            {"id": "tr", "kind": "timeRange", "name": "tr", "enabled": true,
             "params": {"windows": [{"days": "", "start": "00:00", "end": "00:00"}]}},
            {"id": "out", "kind": "debug", "name": "out", "enabled": true, "params": {}}
        ],
        "edges": [{"from": "tr", "to": "out", "fromPort": 0}]
    }))
    .unwrap();
    let dir = tempfile::tempdir().unwrap();
    let mut message = request("hello");
    let result = super::super::engine::run_graph(
        &graph,
        &[],
        dir.path(),
        &mut message,
        &mut ExecContext::new(),
    )
    .await;
    assert!(result.outcomes.iter().all(|o| o.error.is_none()));
    assert_eq!(message.body, b"hello");
    assert!(result
        .outcomes
        .iter()
        .any(|o| o.node_id == "out" && o.active));
    assert!(result
        .edges
        .iter()
        .any(|e| e.from == "tr" && e.to == "out" && e.from_port == 0 && e.frames == 1));
}
