use std::time::Duration;

use super::*;

fn variable() -> EnvVariable {
    EnvVariable {
        name: "token".to_string(),
        value: "abc".to_string(),
        default_value: "def".to_string(),
        length: 12,
        description: "演示变量".to_string(),
        ..EnvVariable::default()
    }
}

#[test]
fn render_runner_wraps_user_source_with_protocol() {
    let rendered = render_runner("func generate(v *EnvVar) (string, error) { return \"\", nil }");
    assert!(rendered.contains("type EnvVar struct"));
    assert!(rendered.contains("func safeGenerate"));
    assert!(rendered.contains("func main()"));
    assert!(rendered.contains("func generate(v *EnvVar) (string, error)"));
    assert!(rendered.contains("runtime/debug"));
}

#[tokio::test]
async fn real_go_script_receives_variable_fields() {
    let temp = tempfile::tempdir().unwrap();
    let source = r#"
func generate(v *EnvVar) (string, error) {
    return fmt.Sprintf("%s|%s|%d|%s|%s", v.Name, v.DefaultValue, v.Length, strings.ToUpper(v.Value), v.Description), nil
}
"#;
    let output = run(temp.path(), source, &variable(), Duration::from_secs(30))
        .await
        .unwrap();
    assert_eq!(output.value, "token|def|12|ABC|演示变量");
    assert!(output.stderr.is_empty());
}

#[tokio::test]
async fn real_go_script_error_includes_message() {
    let temp = tempfile::tempdir().unwrap();
    let source = r#"
func generate(v *EnvVar) (string, error) {
    return "", fmt.Errorf("boom")
}
"#;
    let error = run(temp.path(), source, &variable(), Duration::from_secs(30))
        .await
        .unwrap_err();
    assert!(error.contains("boom"));
}

#[tokio::test]
async fn real_go_script_panic_includes_stack() {
    let temp = tempfile::tempdir().unwrap();
    let source = r#"
func generate(v *EnvVar) (string, error) {
    panic("kaboom")
}
"#;
    let error = run(temp.path(), source, &variable(), Duration::from_secs(30))
        .await
        .unwrap_err();
    assert!(error.contains("kaboom"));
    assert!(error.contains("goroutine"));
}

#[tokio::test]
async fn real_go_script_timeout_is_enforced() {
    let temp = tempfile::tempdir().unwrap();
    let source = r#"
func generate(v *EnvVar) (string, error) {
    time.Sleep(2 * time.Second)
    return "late", nil
}
"#;
    let error = run(temp.path(), source, &variable(), Duration::from_millis(200))
        .await
        .unwrap_err();
    assert!(error.contains("执行超过"));
}

#[tokio::test]
async fn empty_or_oversized_source_is_rejected() {
    let temp = tempfile::tempdir().unwrap();
    let error = run(temp.path(), "   ", &variable(), Duration::from_secs(5))
        .await
        .unwrap_err();
    assert!(error.contains("不能为空"));
    let oversized = "a".repeat(MAX_SCRIPT_BYTES + 1);
    let error = run(temp.path(), &oversized, &variable(), Duration::from_secs(5))
        .await
        .unwrap_err();
    assert!(error.contains("上限"));
}
