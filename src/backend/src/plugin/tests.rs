use std::fs;

use super::manifest::{extract_inline_manifest, PluginManifest};
use super::model::HookKind;
use super::store::PluginStore;

fn manifest_json(extra: &str) -> String {
    format!(r#"{{"name":"demo","version":"1.0.0","hooks":["preSend"]{extra}}}"#)
}

#[test]
fn manifest_parses_with_defaults() {
    let manifest = PluginManifest::parse(manifest_json("").as_bytes()).unwrap();
    assert_eq!(manifest.name, "demo");
    assert_eq!(manifest.priority, 500);
    assert_eq!(manifest.timeout_ms, 200);
    assert_eq!(manifest.entry, "main.go");
    assert_eq!(manifest.scope_names(), vec!["proxy", "replay"]);
}

#[test]
fn manifest_rejects_reserved_priority_zero() {
    let error = PluginManifest::parse(manifest_json(r#","priority":0"#).as_bytes()).unwrap_err();
    assert!(error.contains("reserved for built-in"), "{error}");
}

#[test]
fn manifest_rejects_empty_hooks_and_unknown_hook() {
    let error = PluginManifest::parse(br#"{"name":"demo","version":"1","hooks":[]}"#).unwrap_err();
    assert!(error.contains("hooks are empty"), "{error}");
    let error =
        PluginManifest::parse(br#"{"name":"demo","version":"1","hooks":["fly"]}"#).unwrap_err();
    assert!(error.contains("unknown hook"), "{error}");
}

#[test]
fn manifest_rejects_traversal_entries() {
    let error = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["preSend"],"entry":"../x.go"}"#,
    )
    .unwrap_err();
    assert!(error.contains("plain file name"), "{error}");
    let error = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["preSend"],"ui":{"entry":"../evil.html"}}"#,
    )
    .unwrap_err();
    assert!(error.contains("ui/"), "{error}");
}

#[test]
fn manifest_validates_ui_icon() {
    let ok = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["preSend"],"ui":{"entry":"ui/index.html","icon":"bug"}}"#,
    )
    .unwrap();
    assert_eq!(
        ok.ui.as_ref().and_then(|ui| ui.icon.as_deref()),
        Some("bug")
    );

    let no_icon = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["preSend"],"ui":{"entry":"ui/index.html"}}"#,
    )
    .unwrap();
    assert!(no_icon.ui.as_ref().unwrap().icon.is_none());

    let error = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["preSend"],"ui":{"entry":"ui/index.html","icon":"skull"}}"#,
    )
    .unwrap_err();
    assert!(error.contains("not supported"), "{error}");
}

#[test]
fn manifest_validates_config_schema_field_types() {
    let error = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["preSend"],"configSchema":{"properties":{"k":{"type":"funky"}}}}"#,
    )
    .unwrap_err();
    assert!(error.contains("unsupported type"), "{error}");
    let ok = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["preSend"],"configSchema":{"properties":{"k":{"type":"enum","options":["a","b"]}}}}"#,
    )
    .unwrap();
    assert!(ok.has_config_schema());
}

#[test]
fn inline_manifest_requires_first_line_comment() {
    let source =
        "//dingdong:plugin {\"name\":\"a\",\"version\":\"1\",\"hooks\":[\"decode\"]}\npackage x";
    let inline = extract_inline_manifest(source).unwrap();
    let manifest = PluginManifest::parse(inline.as_bytes()).unwrap();
    assert_eq!(manifest.hooks, vec![HookKind::Decode]);
    assert!(extract_inline_manifest("package main").is_none());
}

fn write_dir_plugin(root: &std::path::Path, name: &str, extra: &str) -> std::path::PathBuf {
    let dir = root.join(name);
    fs::create_dir_all(&dir).unwrap();
    fs::write(
        dir.join("plugin.yaml"),
        format!("name: {name}\nversion: \"1.0.0\"\nhooks: [preSend]\n{extra}"),
    )
    .unwrap();
    fs::write(dir.join("main.go"), "package main\n").unwrap();
    dir
}

#[test]
fn store_adds_directory_plugin_and_enforces_unique_names() {
    let temp = tempfile::tempdir().unwrap();
    let config = temp.path().join("config");
    let store = PluginStore::new(&config).unwrap();
    let source = write_dir_plugin(temp.path(), "alpha", "");
    let added = store.add_from_path(&source).unwrap();
    assert!(!added.enabled);
    assert!(store.plugin_dir(&added).join("plugin.yaml").is_file());
    assert!(store.plugin_dir(&added).join("main.go").is_file());

    let duplicate = write_dir_plugin(temp.path(), "alpha", "");
    let error = store.add_from_path(&duplicate).unwrap_err();
    assert!(error.contains("already used"), "{error}");
}

#[test]
fn store_imports_legacy_plugin_json_manifest() {
    let temp = tempfile::tempdir().unwrap();
    let store = PluginStore::new(&temp.path().join("config")).unwrap();
    let dir = temp.path().join("legacy");
    fs::create_dir_all(&dir).unwrap();
    fs::write(
        dir.join("plugin.json"),
        br#"{"name":"legacy","version":"1.0.0","hooks":["preSend"]}"#,
    )
    .unwrap();
    fs::write(dir.join("main.go"), "package main\n").unwrap();
    let added = store.add_from_path(&dir).unwrap();
    assert_eq!(added.manifest.name, "legacy");
    assert!(store.plugin_dir(&added).join("plugin.yaml").is_file());
}

#[test]
fn store_adds_single_file_plugin_via_inline_manifest() {
    let temp = tempfile::tempdir().unwrap();
    let config = temp.path().join("config");
    let store = PluginStore::new(&config).unwrap();
    let file = temp.path().join("solo.go");
    fs::write(
        &file,
        "//dingdong:plugin {\"name\":\"solo\",\"version\":\"2.0\",\"hooks\":[\"decode\"],\"priority\":42}\npackage main\n",
    )
    .unwrap();
    let added = store.add_from_path(&file).unwrap();
    assert_eq!(added.manifest.priority, 42);
    assert!(store.read_source(&added).unwrap().contains("package main"));

    let bare = temp.path().join("bare.go");
    fs::write(&bare, "package main\n").unwrap();
    let error = store.add_from_path(&bare).unwrap_err();
    assert!(error.contains("manifest comment"), "{error}");
}

#[test]
fn store_sorts_by_priority_then_name() {
    let temp = tempfile::tempdir().unwrap();
    let store = PluginStore::new(&temp.path().join("config")).unwrap();
    for (name, extra) in [
        ("zeta", "priority: 100"),
        ("beta", "priority: 100"),
        ("gamma", "priority: 10"),
    ] {
        let dir = write_dir_plugin(temp.path(), name, extra);
        store.add_from_path(&dir).unwrap();
    }
    let names: Vec<String> = store
        .list()
        .iter()
        .map(|plugin| plugin.manifest.name.clone())
        .collect();
    assert_eq!(names, vec!["gamma", "beta", "zeta"]);
}

#[test]
fn store_set_priority_rejects_zero_and_reorders() {
    let temp = tempfile::tempdir().unwrap();
    let store = PluginStore::new(&config_dir(temp.path())).unwrap();
    let dir = write_dir_plugin(temp.path(), "alpha", "");
    let added = store.add_from_path(&dir).unwrap();
    let error = store.set_priority(&added.id, 0).unwrap_err();
    assert!(error.contains("reserved"), "{error}");
    let error = store.set_priority(&added.id, 1_000_000).unwrap_err();
    assert!(error.contains("at most"), "{error}");
    let list = store.set_priority(&added.id, 7).unwrap();
    assert_eq!(list[0].manifest.priority, 7);
}

#[test]
fn store_enable_and_remove_roundtrip() {
    let temp = tempfile::tempdir().unwrap();
    let store = PluginStore::new(&config_dir(temp.path())).unwrap();
    let dir = write_dir_plugin(temp.path(), "alpha", "");
    let added = store.add_from_path(&dir).unwrap();
    let plugin_dir = store.plugin_dir(&added);
    let list = store.set_enabled(&added.id, true).unwrap();
    assert!(list[0].enabled);
    let removed = store.remove(&added.id).unwrap().unwrap();
    assert_eq!(removed, plugin_dir);
    assert!(store.list().is_empty());
    assert!(store.remove(&added.id).unwrap().is_none());
}

#[test]
fn store_config_roundtrip_and_default() {
    let temp = tempfile::tempdir().unwrap();
    let store = PluginStore::new(&config_dir(temp.path())).unwrap();
    let dir = write_dir_plugin(temp.path(), "alpha", "");
    let added = store.add_from_path(&dir).unwrap();
    assert_eq!(store.read_config(&added).unwrap(), serde_json::json!({}));
    store
        .write_config(&added, &serde_json::json!({"key": "value"}))
        .unwrap();
    assert_eq!(
        store.read_config(&added).unwrap(),
        serde_json::json!({"key": "value"})
    );
}

#[test]
fn store_persists_across_reopen() {
    let temp = tempfile::tempdir().unwrap();
    let config = config_dir(temp.path());
    let store = PluginStore::new(&config).unwrap();
    let dir = write_dir_plugin(temp.path(), "alpha", "");
    let added = store.add_from_path(&dir).unwrap();
    store.set_enabled(&added.id, true).unwrap();
    drop(store);
    let reopened = PluginStore::new(&config).unwrap();
    let list = reopened.list();
    assert_eq!(list.len(), 1);
    assert!(list[0].enabled);
    assert_eq!(list[0].manifest.name, "alpha");
}

#[test]
fn store_rejects_corrupt_store_file() {
    let temp = tempfile::tempdir().unwrap();
    let config = config_dir(temp.path());
    fs::create_dir_all(&config).unwrap();
    fs::write(config.join("plugins.yaml"), b"version: [").unwrap();
    match PluginStore::new(&config) {
        Err(error) => assert!(
            error.contains("插件") || error.contains("plugin"),
            "{error}"
        ),
        Ok(_) => panic!("corrupt plugin store must fail to load"),
    }
}

fn config_dir(root: &std::path::Path) -> std::path::PathBuf {
    root.join("config")
}
