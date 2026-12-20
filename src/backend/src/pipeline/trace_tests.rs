use std::sync::atomic::Ordering;

use super::*;

#[test]
fn gate_disabled_by_default_and_zero_cost() {
    let gate = TraceGate::default();
    assert!(!gate.enabled());
    assert!(gate.try_acquire().is_none());
    assert_eq!(gate.dropped_runs(), 0);
}

#[test]
fn gate_throttles_and_counts_drops() {
    let gate = TraceGate::default();
    gate.set_enabled(true);
    let first = gate.try_acquire().expect("首次必过");
    assert_eq!(first, 1);
    // 紧随的第二次被节流丢弃。
    assert!(gate.try_acquire().is_none());
    assert_eq!(gate.dropped_runs(), 1);
    // 手动把上次发射时间拨回 300ms 前。
    {
        let mut last = gate.last_emit.lock().unwrap();
        *last = Some(Instant::now() - Duration::from_millis(300));
    }
    let second = gate.try_acquire().expect("超过节流窗口应放行");
    assert_eq!(second, 2);
    // 关闭后不再发射。
    gate.set_enabled(false);
    assert!(gate.try_acquire().is_none());
    assert_eq!(gate.dropped_runs.load(Ordering::Relaxed), 1);
}
