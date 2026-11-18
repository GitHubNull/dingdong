use std::fs;
use std::path::Path;
use std::sync::Arc;

use super::runtime::PluginRuntime;
use crate::events::EventSink;

fn sink() -> EventSink {
    Arc::new(|_: &'static str, _: serde_json::Value| {})
}

fn add_plugin(
    runtime: &PluginRuntime,
    root: &Path,
    name: &str,
    priority: u32,
    hooks: &str,
    timeout_ms: u64,
    source: &str,
) -> String {
    let dir = root.join(name);
    fs::create_dir_all(&dir).unwrap();
    fs::write(
        dir.join("plugin.yaml"),
        format!(
            "name: {name}\nversion: \"1.0.0\"\nhooks: {hooks}\npriority: {priority}\ntimeoutMs: {timeout_ms}\n"
        ),
    )
    .unwrap();
    fs::write(dir.join("main.go"), source).unwrap();
    runtime.add_plugin(&dir).unwrap().id
}

const NOOP_SOURCE: &str = "const pluginNoop = 1\n";

const ACTION_SOURCE: &str = r#"
func onAction(action string, payload []byte) any {
    return map[string]any{"ok": true, "data": action}
}
"#;

#[tokio::test]
async fn start_enabled_only_starts_enabled_plugins() {
    let temp = tempfile::tempdir().unwrap();
    let runtime = PluginRuntime::new(&temp.path().join("config"), sink()).unwrap();
    let enabled = add_plugin(
        &runtime,
        temp.path(),
        "enabled-one",
        10,
        r#"["lifecycle"]"#,
        2000,
        NOOP_SOURCE,
    );
    let disabled = add_plugin(
        &runtime,
        temp.path(),
        "disabled-one",
        20,
        r#"["lifecycle"]"#,
        2000,
        NOOP_SOURCE,
    );
    runtime.store().set_enabled(&enabled, true).unwrap();

    runtime.start_enabled().await;

    let infos = runtime.list_info();
    let enabled_info = infos.iter().find(|info| info.id == enabled).unwrap();
    let disabled_info = infos.iter().find(|info| info.id == disabled).unwrap();
    assert_eq!(enabled_info.status, super::model::PluginStatus::Running);
    assert_eq!(disabled_info.status, super::model::PluginStatus::Stopped);
    runtime.set_enabled(&enabled, false).await.unwrap();
}

#[tokio::test]
async fn call_action_starts_enabled_but_stopped_plugin() {
    let temp = tempfile::tempdir().unwrap();
    let runtime = PluginRuntime::new(&temp.path().join("config"), sink()).unwrap();
    let dir = temp.path().join("action");
    fs::create_dir_all(&dir).unwrap();
    fs::write(
        dir.join("plugin.yaml"),
        "name: action\nversion: \"1.0.0\"\nhooks: [lifecycle]\nactions:\n  - id: ping\n    title: Ping\n",
    )
    .unwrap();
    fs::write(dir.join("main.go"), ACTION_SOURCE).unwrap();
    let id = runtime.add_plugin(&dir).unwrap().id;
    runtime.store().set_enabled(&id, true).unwrap();
    assert_eq!(runtime.host_count(), 0);

    let first = runtime
        .call_action(&id, "ping", serde_json::json!({}))
        .await
        .unwrap();
    assert_eq!(first["data"], "ping");
    assert_eq!(runtime.host_count(), 1);
    runtime.set_enabled(&id, false).await.unwrap();
}

#[tokio::test]
async fn concurrent_actions_start_one_host() {
    let temp = tempfile::tempdir().unwrap();
    let runtime = PluginRuntime::new(&temp.path().join("config"), sink()).unwrap();
    let dir = temp.path().join("action");
    fs::create_dir_all(&dir).unwrap();
    fs::write(
        dir.join("plugin.yaml"),
        "name: action\nversion: \"1.0.0\"\nhooks: [lifecycle]\nactions:\n  - id: ping\n    title: Ping\n",
    )
    .unwrap();
    fs::write(dir.join("main.go"), ACTION_SOURCE).unwrap();
    let id = runtime.add_plugin(&dir).unwrap().id;
    runtime.store().set_enabled(&id, true).unwrap();

    let (left, right) = tokio::join!(
        runtime.call_action(&id, "ping", serde_json::json!({})),
        runtime.call_action(&id, "ping", serde_json::json!({}))
    );
    assert!(left.is_ok(), "{left:?}");
    assert!(right.is_ok(), "{right:?}");
    assert_eq!(runtime.host_count(), 1);
    runtime.set_enabled(&id, false).await.unwrap();
}

#[tokio::test]
async fn call_action_rejects_disabled_plugin() {
    let temp = tempfile::tempdir().unwrap();
    let runtime = PluginRuntime::new(&temp.path().join("config"), sink()).unwrap();
    let dir = temp.path().join("action");
    fs::create_dir_all(&dir).unwrap();
    fs::write(
        dir.join("plugin.yaml"),
        "name: action\nversion: \"1.0.0\"\nhooks: [lifecycle]\nactions:\n  - id: ping\n    title: Ping\n",
    )
    .unwrap();
    fs::write(dir.join("main.go"), ACTION_SOURCE).unwrap();
    let id = runtime.add_plugin(&dir).unwrap().id;

    let error = runtime
        .call_action(&id, "ping", serde_json::json!({}))
        .await
        .unwrap_err();
    assert!(error.contains("is not enabled"), "{error}");
    assert_eq!(runtime.host_count(), 0);
}
