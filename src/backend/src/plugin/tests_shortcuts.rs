use super::manifest::PluginManifest;
use super::manifest_actions::{MAX_ACTIONS, MAX_ACTION_GROUP_BYTES, MAX_ACTION_ID_BYTES};
use super::protocol::WireHook;
use super::scaffold::{render_plugin, wire_capabilities};

fn actions_json(actions: &str) -> String {
    format!(r#"{{"name":"demo","version":"1.0.0","hooks":["passive"],"actions":{actions}}}"#)
}

fn on_action_source() -> &'static str {
    "func analyze(item *HistoryItem) *Finding { return nil }\n\nfunc onAction(action string, payload json.RawMessage) any {\n    return action\n}\n"
}

#[test]
fn manifest_actions_default_empty() {
    let manifest =
        PluginManifest::parse(br#"{"name":"demo","version":"1.0.0","hooks":["passive"]}"#).unwrap();
    assert!(manifest.actions.is_empty());
    assert!(!manifest.has_actions());
}

#[test]
fn manifest_parses_actions() {
    let manifest = PluginManifest::parse(
        actions_json(r#"[{"id":"ping","title":"Ping 动作","description":"回显"}]"#).as_bytes(),
    )
    .unwrap();
    assert!(manifest.has_actions());
    assert_eq!(manifest.actions.len(), 1);
    assert_eq!(manifest.actions[0].id, "ping");
    assert_eq!(manifest.actions[0].title, "Ping 动作");
    assert_eq!(manifest.actions[0].description, "回显");
}

#[test]
fn manifest_rejects_duplicate_action_ids() {
    let error = PluginManifest::parse(
        actions_json(r#"[{"id":"ping","title":"A"},{"id":"ping","title":"B"}]"#).as_bytes(),
    )
    .unwrap_err();
    assert!(error.contains("duplicated"), "{error}");
}

#[test]
fn manifest_rejects_invalid_action_ids() {
    let error = PluginManifest::parse(actions_json(r#"[{"id":"bad id!","title":"A"}]"#).as_bytes())
        .unwrap_err();
    assert!(error.contains("letters, digits"), "{error}");
    let error =
        PluginManifest::parse(actions_json(r#"[{"id":"","title":"A"}]"#).as_bytes()).unwrap_err();
    assert!(error.contains("id is empty"), "{error}");
}

#[test]
fn manifest_rejects_action_id_over_limit() {
    let long_id = "a".repeat(MAX_ACTION_ID_BYTES + 1);
    let json = format!(r#"[{{"id":"{long_id}","title":"A"}}]"#);
    let error = PluginManifest::parse(actions_json(&json).as_bytes()).unwrap_err();
    assert!(error.contains("exceeds 64 bytes"), "{error}");
}

#[test]
fn manifest_rejects_action_title_variants() {
    let error = PluginManifest::parse(actions_json(r#"[{"id":"ping","title":"  "}]"#).as_bytes())
        .unwrap_err();
    assert!(error.contains("title is empty"), "{error}");
    let long_title = "t".repeat(129);
    let json = format!(r#"[{{"id":"ping","title":"{long_title}"}}]"#);
    let error = PluginManifest::parse(actions_json(&json).as_bytes()).unwrap_err();
    assert!(error.contains("title exceeds 128 bytes"), "{error}");
}

#[test]
fn manifest_rejects_too_many_actions() {
    let entries: Vec<String> = (0..=MAX_ACTIONS)
        .map(|i| format!(r#"{{"id":"act{i}","title":"A"}}"#))
        .collect();
    let json = format!("[{}]", entries.join(","));
    let error = PluginManifest::parse(actions_json(&json).as_bytes()).unwrap_err();
    assert!(error.contains("exceed 64 entries"), "{error}");
}

#[test]
fn scaffold_requires_on_action_when_actions_declared_without_ui() {
    let manifest =
        PluginManifest::parse(actions_json(r#"[{"id":"ping","title":"Ping"}]"#).as_bytes())
            .unwrap();
    assert!(manifest.ui.is_none());
    let error = render_plugin(
        &manifest,
        "func analyze(item *HistoryItem) *Finding { return nil }\n",
    )
    .unwrap_err();
    assert!(error.contains("onAction"), "{error}");

    let rendered = render_plugin(&manifest, on_action_source()).unwrap();
    assert!(rendered.contains("case \"action\":"), "missing action arm");
}

#[test]
fn scaffold_action_capability_when_actions_declared_without_ui() {
    let manifest =
        PluginManifest::parse(actions_json(r#"[{"id":"ping","title":"Ping"}]"#).as_bytes())
            .unwrap();
    let source = on_action_source();
    let caps = wire_capabilities(&manifest, source);
    assert!(caps.contains(&WireHook::Action), "caps: {caps:?}");
    assert!(!caps.contains(&WireHook::ConfigPush));
}

#[test]
fn scaffold_without_actions_keeps_ui_only_behavior() {
    let manifest =
        PluginManifest::parse(br#"{"name":"demo","version":"1.0.0","hooks":["passive"]}"#).unwrap();
    let source = "func analyze(item *HistoryItem) *Finding { return nil }\n";
    let caps = wire_capabilities(&manifest, source);
    assert!(!caps.contains(&WireHook::Action), "caps: {caps:?}");
    let rendered = render_plugin(&manifest, source).unwrap();
    assert!(!rendered.contains("case \"action\":"));
}

#[test]
fn scaffold_ui_plus_actions_needs_on_action_once() {
    let manifest = PluginManifest::parse(
        br#"{"name":"demo","version":"1.0.0","hooks":["passive"],"ui":{"entry":"ui/page.html"},"actions":[{"id":"ping","title":"Ping"}]}"#,
    )
    .unwrap();
    let rendered = render_plugin(&manifest, on_action_source()).unwrap();
    assert!(rendered.contains("case \"action\":"));
    let caps = wire_capabilities(&manifest, on_action_source());
    assert!(caps.contains(&WireHook::Action));
}

#[test]
fn manifest_parses_send_target_flags() {
    let manifest = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["lifecycle"],"ui":{"entry":"ui/index.html"},"actions":[{"id":"a","title":"A","sendTarget":true,"singleSelectionOnly":true,"openWorkspace":true}]}"#,
    )
    .unwrap();
    let action = &manifest.actions[0];
    assert!(action.send_target);
    assert!(action.single_selection_only);
    assert!(action.open_workspace);

    let immediate = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["lifecycle"],"actions":[{"id":"a","title":"A","sendTarget":true}]}"#,
    )
    .unwrap();
    assert!(immediate.actions[0].send_target);
    assert!(!immediate.actions[0].single_selection_only);
    assert!(!immediate.actions[0].open_workspace);
}

#[test]
fn manifest_rejects_invalid_send_target_flags() {
    let error = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["lifecycle"],"actions":[{"id":"a","title":"A","singleSelectionOnly":true}]}"#,
    )
    .unwrap_err();
    assert!(error.contains("requires sendTarget"), "{error}");

    let error = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["lifecycle"],"actions":[{"id":"a","title":"A","sendTarget":true,"openWorkspace":true}]}"#,
    )
    .unwrap_err();
    assert!(error.contains("ui section"), "{error}");
}

#[test]
fn manifest_parses_action_group() {
    let manifest = PluginManifest::parse(
        r#"{"name":"demo","version":"1","hooks":["lifecycle"],"actions":[{"id":"a","title":"A","sendTarget":true,"group":"扫描"}]}"#
            .as_bytes(),
    )
    .unwrap();
    assert_eq!(manifest.actions[0].group.as_deref(), Some("扫描"));

    let plain = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["lifecycle"],"actions":[{"id":"a","title":"A","sendTarget":true}]}"#,
    )
    .unwrap();
    assert!(plain.actions[0].group.is_none());
}

#[test]
fn manifest_rejects_action_group_without_send_target() {
    let error = PluginManifest::parse(
        r#"{"name":"demo","version":"1","hooks":["lifecycle"],"actions":[{"id":"a","title":"A","group":"扫描"}]}"#
            .as_bytes(),
    )
    .unwrap_err();
    assert!(error.contains("group requires sendTarget"), "{error}");
}

#[test]
fn manifest_rejects_action_group_whitespace_and_empty() {
    let error = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["lifecycle"],"actions":[{"id":"a","title":"A","sendTarget":true,"group":"  "}]}"#,
    )
    .unwrap_err();
    assert!(error.contains("group is empty"), "{error}");

    let error = PluginManifest::parse(
        r#"{"name":"demo","version":"1","hooks":["lifecycle"],"actions":[{"id":"a","title":"A","sendTarget":true,"group":" 扫描"}]}"#
            .as_bytes(),
    )
    .unwrap_err();
    assert!(error.contains("leading or trailing whitespace"), "{error}");
}

#[test]
fn manifest_rejects_action_group_over_limit() {
    let long_group = "g".repeat(MAX_ACTION_GROUP_BYTES + 1);
    let json = format!(r#"[{{"id":"a","title":"A","sendTarget":true,"group":"{long_group}"}}]"#);
    let error = PluginManifest::parse(actions_json(&json).as_bytes()).unwrap_err();
    assert!(error.contains("exceeds 64 bytes"), "{error}");
}

#[test]
fn manifest_keeps_group_order_and_repeats() {
    let manifest = PluginManifest::parse(
        r#"{"name":"demo","version":"1","hooks":["lifecycle"],"actions":[{"id":"a","title":"A","sendTarget":true,"group":"扫描"},{"id":"b","title":"B","sendTarget":true,"group":"Header"},{"id":"c","title":"C","sendTarget":true,"group":"扫描"}]}"#
            .as_bytes(),
    )
    .unwrap();
    let groups: Vec<_> = manifest
        .actions
        .iter()
        .map(|action| action.group.as_deref())
        .collect();
    assert_eq!(groups, vec![Some("扫描"), Some("Header"), Some("扫描")]);
}
