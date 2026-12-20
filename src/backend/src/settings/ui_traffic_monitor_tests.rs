use super::*;

#[test]
fn legacy_file_without_traffic_monitor_defaults_to_enabled_5s() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(&path, b"version: 3\nlanguage: zh-CN\ntheme: dark\n").unwrap();
    let settings = UiSettingsStore::load(path).snapshot();
    assert_eq!(settings.traffic_monitor, TrafficMonitorSettings::default());
    assert!(settings.traffic_monitor.enabled);
    assert_eq!(settings.traffic_monitor.interval_ms, 5000);
}

#[test]
fn traffic_monitor_partial_and_boundary_values_round_trip() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(&path, b"version: 3\ntrafficMonitor:\n  enabled: false\n").unwrap();
    let settings = UiSettingsStore::load(path.clone()).snapshot();
    assert!(!settings.traffic_monitor.enabled);
    assert_eq!(settings.traffic_monitor.interval_ms, 5000);

    let store = UiSettingsStore::load(path.clone());
    for interval_ms in [1500, 5000, 15000] {
        let saved = store
            .replace(UiSettings {
                traffic_monitor: TrafficMonitorSettings {
                    enabled: true,
                    interval_ms,
                },
                ..UiSettings::default()
            })
            .unwrap();
        assert_eq!(saved.traffic_monitor.interval_ms, interval_ms);
        assert_eq!(UiSettingsStore::load(path.clone()).snapshot(), saved);
    }
}

#[test]
fn out_of_range_traffic_monitor_interval_is_rejected() {
    let temp = tempfile::tempdir().unwrap();
    let store = UiSettingsStore::load(temp.path().join("ui.yaml"));
    for interval_ms in [0, 1499, 15001, u64::MAX] {
        let result = store.replace(UiSettings {
            traffic_monitor: TrafficMonitorSettings {
                enabled: true,
                interval_ms,
            },
            ..UiSettings::default()
        });
        assert!(result.is_err(), "interval {interval_ms} must be rejected");
    }
    assert_eq!(store.snapshot(), UiSettings::default());
}

#[test]
fn invalid_traffic_monitor_in_file_falls_back_to_defaults() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("ui.yaml");
    std::fs::write(
        &path,
        b"version: 3\ntrafficMonitor:\n  enabled: true\n  intervalMs: 200\n",
    )
    .unwrap();
    assert_eq!(
        UiSettingsStore::load(path).snapshot(),
        UiSettings::default()
    );
}
