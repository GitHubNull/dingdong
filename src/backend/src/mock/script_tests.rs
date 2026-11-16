use std::collections::HashMap;
use std::time::Duration;

use super::*;

fn request<'a>(headers: &'a HashMap<String, String>, body: &'a [u8]) -> ScriptRequest<'a> {
    ScriptRequest {
        method: "POST",
        url: "https://a.test/x",
        headers,
        body,
    }
}

#[test]
fn template_contains_protocol_pieces() {
    let rendered =
        render_runner("func handle(req *MockRequest) (*MockResponse, error) { return nil, nil }");
    assert!(rendered.contains("type MockRequest struct"));
    assert!(rendered.contains("type MockResponse struct"));
    assert!(rendered.contains("func safeHandle"));
    assert!(rendered.contains("func main()"));
    assert!(rendered.contains("runtime/debug"));
}

#[tokio::test]
async fn real_go_script_returns_response() {
    let temp = tempfile::tempdir().unwrap();
    let source = r#"
func handle(req *MockRequest) (*MockResponse, error) {
    return &MockResponse{
        Status:  202,
        Headers: map[string]string{"X-Echo": strings.ToUpper(req.Method)},
        Body:    []byte(fmt.Sprintf("%s|%s", req.URL, string(req.Body))),
    }, nil
}
"#;
    let headers = HashMap::new();
    let output = run(
        temp.path(),
        source,
        &request(&headers, b"hello"),
        Duration::from_secs(30),
    )
    .await
    .unwrap();
    assert_eq!(output.status, 202);
    assert_eq!(output.headers["X-Echo"], "POST");
    assert_eq!(output.body, b"https://a.test/x|hello");
}

#[tokio::test]
async fn real_go_script_error_includes_message() {
    let temp = tempfile::tempdir().unwrap();
    let source = r#"
func handle(req *MockRequest) (*MockResponse, error) {
    return nil, fmt.Errorf("boom")
}
"#;
    let headers = HashMap::new();
    let error = run(
        temp.path(),
        source,
        &request(&headers, b""),
        Duration::from_secs(30),
    )
    .await
    .unwrap_err();
    assert!(error.contains("boom"));
}

#[tokio::test]
async fn real_go_script_panic_includes_stack() {
    let temp = tempfile::tempdir().unwrap();
    let source = r#"
func handle(req *MockRequest) (*MockResponse, error) {
    panic("kaboom")
}
"#;
    let headers = HashMap::new();
    let error = run(
        temp.path(),
        source,
        &request(&headers, b""),
        Duration::from_secs(30),
    )
    .await
    .unwrap_err();
    assert!(error.contains("kaboom"));
    assert!(error.contains("goroutine"));
}

#[tokio::test]
async fn real_go_script_timeout_is_enforced() {
    let temp = tempfile::tempdir().unwrap();
    let source = r#"
func handle(req *MockRequest) (*MockResponse, error) {
    time.Sleep(2 * time.Second)
    return &MockResponse{Status: 200}, nil
}
"#;
    let headers = HashMap::new();
    let error = run(
        temp.path(),
        source,
        &request(&headers, b""),
        Duration::from_millis(200),
    )
    .await
    .unwrap_err();
    assert!(error.contains("执行超过"));
}
