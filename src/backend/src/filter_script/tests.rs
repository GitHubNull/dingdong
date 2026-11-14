use std::collections::HashMap;
use std::fs;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;

use super::{FilterScript, GoScriptRunner, HistoryItem, ScriptLibraryStore};

fn item(id: i64) -> HistoryItem {
    HistoryItem {
        id,
        method: "GET".to_string(),
        url: "https://example.test/path".to_string(),
        protocol: "https".to_string(),
        host: "example.test".to_string(),
        target_port: 443,
        path: "/path".to_string(),
        query: "a=1".to_string(),
        request_headers: HashMap::new(),
        response_headers: HashMap::new(),
        request_body: String::new(),
        response_body: None,
        status_code: 200,
        has_response: true,
        mime: "text/plain".to_string(),
        file_extension: String::new(),
        has_url_params: true,
        has_body_params: false,
        note: String::new(),
        color: String::new(),
        listener_port: Some(8888),
        timestamp: "2026-10-31T12:00:00Z".to_string(),
        duration_ms: 12,
        in_scope: true,
    }
}

fn cancel() -> Arc<AtomicBool> {
    Arc::new(AtomicBool::new(false))
}

fn script(name: &str, source: &str) -> FilterScript {
    FilterScript {
        id: String::new(),
        name: name.to_string(),
        source: source.to_string(),
        updated_at: String::new(),
        enabled: false,
    }
}

#[tokio::test]
async fn real_go_matches_and_preserves_binary_and_nil_bodies() {
    let temp = tempfile::tempdir().unwrap();
    let runner = GoScriptRunner::new(temp.path());
    let source = r#"
import "bytes"
func matches(item *HistoryItem) bool {
    return item.Method == "POST" &&
        bytes.Equal(item.RequestBody, []byte{0, 1, 0, 255}) &&
        item.ResponseBody == nil && item.ListenerPort != nil && *item.ListenerPort == 8888
}
"#;
    let mut first = item(1);
    first.method = "POST".to_string();
    first.request_body = STANDARD.encode([0, 1, 0, 255]);
    let mut second = item(2);
    second.method = "POST".to_string();
    second.request_body = STANDARD.encode([0, 1, 0, 255]);
    second.response_body = Some(STANDARD.encode([]));
    let result = runner
        .run(source, &[first, second, item(3)], cancel())
        .await
        .unwrap();
    assert_eq!(result.matched_ids, vec![1]);
    assert!(result.errors.is_empty());
}

#[tokio::test]
async fn cache_hits_and_source_changes_create_a_new_binary() {
    let temp = tempfile::tempdir().unwrap();
    let runner = GoScriptRunner::new(temp.path());
    let source = "func matches(item *HistoryItem) bool { return item.ID == 1 }";
    runner.run(source, &[item(1)], cancel()).await.unwrap();
    let binary_dir = temp.path().join("binaries");
    let first_path = fs::read_dir(&binary_dir)
        .unwrap()
        .next()
        .unwrap()
        .unwrap()
        .path();
    let first_modified = fs::metadata(&first_path).unwrap().modified().unwrap();

    runner.run(source, &[item(1)], cancel()).await.unwrap();
    assert_eq!(
        fs::metadata(&first_path).unwrap().modified().unwrap(),
        first_modified
    );
    assert_eq!(fs::read_dir(&binary_dir).unwrap().count(), 1);

    let changed = "func matches(item *HistoryItem) bool { return true }";
    let result = runner.run(changed, &[item(2)], cancel()).await.unwrap();
    assert_eq!(result.matched_ids, vec![2]);
    assert_eq!(fs::read_dir(&binary_dir).unwrap().count(), 2);
}

#[tokio::test]
async fn panic_becomes_an_item_error_and_other_items_continue() {
    let temp = tempfile::tempdir().unwrap();
    let runner = GoScriptRunner::new(temp.path());
    let source = r#"
func matches(item *HistoryItem) bool {
    if item.ID == 2 { panic("boom") }
    return true
}
"#;
    let result = runner
        .run(source, &[item(1), item(2), item(3)], cancel())
        .await
        .unwrap();
    assert_eq!(result.matched_ids, vec![1, 3]);
    assert_eq!(result.errors.len(), 1);
    assert_eq!(result.errors[0].id, 2);
    assert!(result.errors[0].error.contains("boom"));
}

#[tokio::test]
async fn compilation_errors_are_reported() {
    let temp = tempfile::tempdir().unwrap();
    let runner = GoScriptRunner::new(temp.path());
    let error = runner
        .run(
            "func matches(item *HistoryItem) bool { return missingName }",
            &[item(1)],
            cancel(),
        )
        .await
        .unwrap_err();
    assert!(error.contains("Go compilation"), "{error}");
    assert!(error.contains("missingName"), "{error}");
}

#[tokio::test]
async fn cancellation_kills_a_running_batch() {
    let temp = tempfile::tempdir().unwrap();
    let runner = GoScriptRunner::new(temp.path());
    let source = r#"
import "time"
func matches(item *HistoryItem) bool {
    if item.ID == 99 { time.Sleep(20 * time.Second) }
    return true
}
"#;
    runner.run(source, &[item(1)], cancel()).await.unwrap();
    let cancelled = cancel();
    let trigger = cancelled.clone();
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_millis(150)).await;
        trigger.store(true, Ordering::Relaxed);
    });
    let started = Instant::now();
    let error = runner
        .run(source, &[item(99)], cancelled)
        .await
        .unwrap_err();
    assert!(error.contains("cancelled"), "{error}");
    assert!(started.elapsed() < Duration::from_secs(5));
}

#[test]
fn library_crud_reload_and_load_file_without_saving() {
    let temp = tempfile::tempdir().unwrap();
    let config = temp.path().join("config");
    let store = ScriptLibraryStore::new(&config).unwrap();
    assert!(store.list().is_empty());
    let saved = store
        .upsert(script(
            "binary",
            "func matches(item *HistoryItem) bool { return true }",
        ))
        .unwrap();
    assert!(!saved.id.is_empty());
    assert!(!saved.updated_at.is_empty());

    let import_path = temp.path().join("imported.go");
    fs::write(
        &import_path,
        "func matches(item *HistoryItem) bool { return false }",
    )
    .unwrap();
    let imported = ScriptLibraryStore::load_file(&import_path).unwrap();
    assert_eq!(imported.name, "imported");
    assert_eq!(store.snapshot().len(), 1);

    let mut updated = saved.clone();
    updated.source = "func matches(item *HistoryItem) bool { return false }".to_string();
    store.upsert(updated).unwrap();
    let reloaded = ScriptLibraryStore::new(&config).unwrap();
    assert_eq!(
        reloaded.list()[0].source,
        saved.source.replace("true", "false")
    );
    assert!(reloaded.delete(&saved.id).unwrap());
    assert!(!reloaded.delete(&saved.id).unwrap());
    assert!(ScriptLibraryStore::new(&config).unwrap().list().is_empty());
}

#[test]
fn library_enforces_single_enabled_selection_and_preserves_timestamps() {
    let temp = tempfile::tempdir().unwrap();
    let config = temp.path().join("config");
    let store = ScriptLibraryStore::new(&config).unwrap();
    let first = store.upsert(script("first", "return true")).unwrap();
    let second = store.upsert(script("second", "return false")).unwrap();
    assert!(!first.enabled && !second.enabled);

    let enabled = store.set_enabled(&first.id, true).unwrap();
    assert!(enabled[0].enabled && !enabled[1].enabled);
    let mut stale_update = first.clone();
    stale_update.enabled = false;
    stale_update.source = "return item.ID == 1".to_string();
    let updated = store.upsert(stale_update).unwrap();
    assert!(updated.enabled);

    let before = store.list();
    let enabled = store.set_enabled(&second.id, true).unwrap();
    assert!(!enabled[0].enabled && enabled[1].enabled);
    assert_eq!(enabled[0].updated_at, before[0].updated_at);
    assert_eq!(enabled[1].updated_at, before[1].updated_at);
    let reloaded = ScriptLibraryStore::new(&config).unwrap();
    assert!(reloaded
        .set_enabled(&second.id, false)
        .unwrap()
        .iter()
        .all(|item| !item.enabled));
    assert!(reloaded.set_enabled("missing", true).is_err());
}

#[test]
fn legacy_library_defaults_to_disabled_and_rejects_multiple_enabled() {
    let temp = tempfile::tempdir().unwrap();
    let config = temp.path().join("config");
    let store = ScriptLibraryStore::new(&config).unwrap();
    store.upsert(script("first", "return true")).unwrap();
    store.upsert(script("second", "return true")).unwrap();
    let path = config.join("request-filter-scripts.yaml");
    let mut value: serde_json::Value = serde_yaml::from_slice(&fs::read(&path).unwrap()).unwrap();
    for item in value.as_array_mut().unwrap() {
        item.as_object_mut().unwrap().remove("enabled");
    }
    fs::write(&path, serde_yaml::to_string(&value).unwrap()).unwrap();
    assert!(ScriptLibraryStore::new(&config)
        .unwrap()
        .list()
        .iter()
        .all(|item| !item.enabled));
    for item in value.as_array_mut().unwrap() {
        item.as_object_mut()
            .unwrap()
            .insert("enabled".to_string(), true.into());
    }
    fs::write(&path, serde_yaml::to_string(&value).unwrap()).unwrap();
    assert!(ScriptLibraryStore::new(&config).is_err());
}

#[test]
fn failed_enabled_persist_does_not_change_memory() {
    let temp = tempfile::tempdir().unwrap();
    let config = temp.path().join("config");
    let store = ScriptLibraryStore::new(&config).unwrap();
    let saved = store.upsert(script("first", "return true")).unwrap();
    let before = store.list();
    fs::remove_file(config.join("request-filter-scripts.yaml")).unwrap();
    fs::remove_dir(&config).unwrap();
    fs::write(&config, "not a directory").unwrap();
    assert!(store.set_enabled(&saved.id, true).is_err());
    assert_eq!(store.list(), before);
}

#[test]
fn corrupted_library_returns_an_error_without_overwriting_it() {
    let temp = tempfile::tempdir().unwrap();
    let config = temp.path().join("config");
    fs::create_dir_all(&config).unwrap();
    let path = config.join("request-filter-scripts.yaml");
    fs::write(&path, b"{broken-json").unwrap();
    let error = ScriptLibraryStore::new(&config).err().unwrap();
    assert!(error.contains("解析") || error.contains("parse"), "{error}");
    assert_eq!(fs::read(&path).unwrap(), b"{broken-json");
}

#[test]
fn library_validates_names_sources_and_file_size() {
    let temp = tempfile::tempdir().unwrap();
    let store = ScriptLibraryStore::new(temp.path()).unwrap();
    assert!(store.upsert(script(" ", "return true")).is_err());
    assert!(store.upsert(script("empty", " ")).is_err());
    assert!(store
        .upsert(script("large", &"x".repeat(128 * 1024 + 1)))
        .is_err());
    let path = temp.path().join("large.go");
    fs::write(&path, "x".repeat(128 * 1024 + 1)).unwrap();
    assert!(ScriptLibraryStore::load_file(path).is_err());
}

#[test]
fn history_item_serializes_with_camel_case_contract() {
    let value = serde_json::to_value(item(7)).unwrap();
    assert_eq!(value["targetPort"], 443);
    assert_eq!(value["requestBody"], "");
    assert_eq!(value["responseBody"], serde_json::Value::Null);
    assert_eq!(value["hasUrlParams"], true);
    assert_eq!(value["listenerPort"], 8888);
    assert_eq!(value["durationMs"], 12);
}
