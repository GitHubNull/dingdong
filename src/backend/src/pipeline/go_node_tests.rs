use std::collections::BTreeMap;

use super::super::context::ExecContext;
use super::super::model::{GoScriptDef, HookPoint, Node, NodeKind};
use super::super::ports::HookMessage;
use super::*;

fn go_available() -> bool {
    std::process::Command::new("go")
        .arg("version")
        .output()
        .map(|output| output.status.success())
        .unwrap_or(false)
}

fn script(source: &str) -> GoScriptDef {
    GoScriptDef {
        id: "s1".to_string(),
        name: "测试脚本".to_string(),
        source: source.to_string(),
        files: vec![],
        description: String::new(),
        enabled: true,
        order: 0,
        created_at: String::new(),
        updated_at: String::new(),
    }
}

fn node() -> Node {
    Node {
        id: "n1".to_string(),
        kind: NodeKind::GoScript,
        name: "go".to_string(),
        enabled: true,
        params: serde_json::Map::new(),
        position: None,
        comment: String::new(),
    }
}

fn message() -> HookMessage {
    HookMessage::request("POST", "http://a.test/", BTreeMap::new(), b"abc".to_vec())
}

#[test]
fn runner_renders_complete_main_package() {
    let rendered =
        render_runner("func transform(in *NodeInput) (*NodeOutput, error) { return nil, nil }");
    assert!(rendered.starts_with("package main"));
    assert!(rendered.contains("func main()"));
    assert!(rendered.contains("func transform(in *NodeInput)"));
}

#[tokio::test]
async fn go_node_transforms_body_and_sets_vars() {
    if !go_available() {
        eprintln!("go not available, skipping");
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let script = script(
        r#"func transform(in *NodeInput) (*NodeOutput, error) {
    body, err := in.Body()
    if err != nil {
        return nil, err
    }
    out := &NodeOutput{SetVars: map[string]string{"seen": in.Method}}
    out.SetBody([]byte(strings.ToUpper(string(body))))
    return out, nil
}"#,
    );
    let mut message = message();
    let mut ctx = ExecContext::new();
    let changed = run(
        dir.path(),
        &script,
        &node(),
        HookPoint::PreDisplay,
        &mut message,
        &mut ctx,
        std::time::Duration::from_secs(10),
    )
    .await
    .unwrap();
    assert!(changed);
    assert_eq!(message.body, b"ABC");
    assert_eq!(ctx.get("seen"), Some("POST"));
}

#[tokio::test]
async fn go_node_error_propagates() {
    if !go_available() {
        eprintln!("go not available, skipping");
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let script = script(
        r#"func transform(in *NodeInput) (*NodeOutput, error) { return nil, fmt.Errorf("boom") }"#,
    );
    let mut message = message();
    let mut ctx = ExecContext::new();
    let error = run(
        dir.path(),
        &script,
        &node(),
        HookPoint::PreDisplay,
        &mut message,
        &mut ctx,
        std::time::Duration::from_secs(10),
    )
    .await
    .unwrap_err();
    assert!(error.contains("boom"));
}

#[tokio::test]
async fn compile_cache_is_reused() {
    if !go_available() {
        eprintln!("go not available, skipping");
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let script = script("func transform(in *NodeInput) (*NodeOutput, error) { return nil, nil }");
    let first = compile_script(dir.path(), &script).await.unwrap();
    let second = compile_script(dir.path(), &script).await.unwrap();
    assert_eq!(first, second);
    assert!(first.is_file());
}

#[tokio::test]
async fn compile_rejects_empty_and_syntax_error() {
    if !go_available() {
        eprintln!("go not available, skipping");
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    assert!(compile_script(dir.path(), &script("   ")).await.is_err());
    let broken = script("func transform( {");
    assert!(compile_script(dir.path(), &broken).await.is_err());
}
