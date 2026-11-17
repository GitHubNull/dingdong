use std::fs;

use super::store::PluginStore;

#[test]
fn store_imports_companion_files_with_hash() {
    let temp = tempfile::tempdir().unwrap();
    let store = PluginStore::new(&temp.path().join("config")).unwrap();
    let dir = temp.path().join("multi");
    fs::create_dir_all(&dir).unwrap();
    fs::write(
        dir.join("plugin.yaml"),
        "name: multi\nversion: \"1.0.0\"\nhooks: [lifecycle]\nfiles: [helper.go]\n",
    )
    .unwrap();
    fs::write(
        dir.join("main.go"),
        "func onLoad(cfg []byte) error { return nil }\n",
    )
    .unwrap();
    fs::write(
        dir.join("helper.go"),
        "package main\n\nfunc helperValue() string { return \"a\" }\n",
    )
    .unwrap();
    let added = store.add_from_path(&dir).unwrap();
    assert!(store.plugin_dir(&added).join("helper.go").is_file());
    let sources = store.read_go_sources(&added).unwrap();
    assert_eq!(sources.companions.len(), 1);
    assert!(sources.combined().contains("helperValue"));

    let other = temp.path().join("multi2");
    fs::create_dir_all(&other).unwrap();
    fs::write(
        other.join("plugin.yaml"),
        "name: multi2\nversion: \"1.0.0\"\nhooks: [lifecycle]\nfiles: [helper.go]\n",
    )
    .unwrap();
    fs::write(
        other.join("main.go"),
        "func onLoad(cfg []byte) error { return nil }\n",
    )
    .unwrap();
    fs::write(
        other.join("helper.go"),
        "package main\n\nfunc helperValue() string { return \"b\" }\n",
    )
    .unwrap();
    let added_other = store.add_from_path(&other).unwrap();
    assert_ne!(added.sha256, added_other.sha256);
}

#[test]
fn store_rejects_invalid_companion_sources() {
    let temp = tempfile::tempdir().unwrap();
    let store = PluginStore::new(&temp.path().join("config")).unwrap();
    let dir = temp.path().join("bad");
    fs::create_dir_all(&dir).unwrap();
    fs::write(
        dir.join("plugin.yaml"),
        "name: bad\nversion: \"1.0.0\"\nhooks: [lifecycle]\nfiles: [helper.go]\n",
    )
    .unwrap();
    fs::write(
        dir.join("main.go"),
        "func onLoad(cfg []byte) error { return nil }\n",
    )
    .unwrap();

    fs::write(dir.join("helper.go"), "func helperValue() {}\n").unwrap();
    let error = store.add_from_path(&dir).unwrap_err();
    assert!(error.contains("package main"), "{error}");

    fs::write(dir.join("helper.go"), "package main\nfunc main() {}\n").unwrap();
    let error = store.add_from_path(&dir).unwrap_err();
    assert!(error.contains("func main"), "{error}");
}

#[test]
fn single_file_plugin_rejects_companion_files() {
    let temp = tempfile::tempdir().unwrap();
    let store = PluginStore::new(&temp.path().join("config")).unwrap();
    let file = temp.path().join("solo.go");
    fs::write(
        &file,
        "//dingdong:plugin {\"name\":\"solo2\",\"version\":\"1\",\"hooks\":[\"decode\"],\"files\":[\"helper.go\"]}\npackage main\n",
    )
    .unwrap();
    let error = store.add_from_path(&file).unwrap_err();
    assert!(error.contains("companion files"), "{error}");
}

#[test]
fn store_imports_static_ui_tree() {
    let temp = tempfile::tempdir().unwrap();
    let store = PluginStore::new(&temp.path().join("config")).unwrap();
    let dir = temp.path().join("static-ui");
    fs::create_dir_all(dir.join("ui/assets")).unwrap();
    fs::write(
        dir.join("plugin.yaml"),
        "name: static-ui\nversion: \"1.0.0\"\nhooks: [lifecycle]\nui:\n  entry: ui/index.html\n  icon: bug\n  mode: static\n",
    )
    .unwrap();
    fs::write(
        dir.join("main.go"),
        "func onLoad(cfg []byte) error { return nil }\n",
    )
    .unwrap();
    fs::write(
        dir.join("ui/index.html"),
        "<html><head></head><body></body></html>",
    )
    .unwrap();
    fs::write(dir.join("ui/assets/app.js"), "console.log(1)").unwrap();
    let added = store.add_from_path(&dir).unwrap();
    assert!(store.plugin_dir(&added).join("ui/assets/app.js").is_file());
    let bundle = store.read_ui(&added).unwrap();
    assert_eq!(bundle.mode, "static");
    assert!(bundle.html.is_none());
    assert!(bundle.entry_url.is_none());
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
