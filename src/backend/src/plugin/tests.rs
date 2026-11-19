use super::manifest::{extract_inline_manifest, PluginManifest};
use super::model::HookKind;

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

#[test]
fn manifest_validates_companion_files() {
    let ok = PluginManifest::parse(
        br#"{"name":"demo","version":"1","hooks":["preSend"],"files":["helper.go","util_2.go"]}"#,
    )
    .unwrap();
    assert_eq!(ok.files, vec!["helper.go", "util_2.go"]);

    for bad in [
        r#"{"name":"demo","version":"1","hooks":["preSend"],"files":["../x.go"]}"#,
        r#"{"name":"demo","version":"1","hooks":["preSend"],"files":["sub/x.go"]}"#,
        r#"{"name":"demo","version":"1","hooks":["preSend"],"files":["main.go"]}"#,
        r#"{"name":"demo","version":"1","hooks":["preSend"],"entry":"main.go","files":["main.go"]}"#,
        r#"{"name":"demo","version":"1","hooks":["preSend"],"files":["a.go","a.go"]}"#,
        r#"{"name":"demo","version":"1","hooks":["preSend"],"files":["con.go"]}"#,
        r#"{"name":"demo","version":"1","hooks":["preSend"],"files":["a.txt"]}"#,
    ] {
        assert!(
            PluginManifest::parse(bad.as_bytes()).is_err(),
            "expected rejection: {bad}"
        );
    }
}
