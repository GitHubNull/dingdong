use std::collections::BTreeMap;
use std::fs;
use std::path::Path;
use std::sync::Arc;

use super::model::{HookKind, RequestHook};
use super::protocol::WireHook;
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

fn input_request() -> RequestHook {
    RequestHook {
        method: "GET".to_string(),
        url: "https://example.test/".to_string(),
        headers: BTreeMap::new(),
        body: Vec::new(),
        content_type: String::new(),
    }
}

const APPEND_SOURCE: &str = r#"
func onRequest(req *Request, scope string, chain *ChainInfo) *RequestMod {
    logf("chain prev=%s/%d next=%s/%d order=%s", chain.Prev.Name, chain.Prev.Priority, chain.Next.Name, chain.Next.Priority, req.Headers["x-order"])
    headers := map[string]string{}
    for k, v := range req.Headers {
        headers[k] = v
    }
    headers["x-order"] = req.Headers["x-order"] + SUFFIX
    return &RequestMod{Headers: headers}
}
"#;

#[tokio::test]
async fn pre_send_chain_runs_in_priority_order_with_chain_context() {
    let temp = tempfile::tempdir().unwrap();
    let runtime = PluginRuntime::new(&temp.path().join("config"), sink()).unwrap();
    let alpha = add_plugin(
        &runtime,
        temp.path(),
        "alpha",
        10,
        r#"["preSend"]"#,
        2000,
        &APPEND_SOURCE.replace("SUFFIX", "\"A\""),
    );
    let beta = add_plugin(
        &runtime,
        temp.path(),
        "beta",
        20,
        r#"["preSend"]"#,
        2000,
        &APPEND_SOURCE.replace("SUFFIX", "\"B\""),
    );
    runtime.set_enabled(&alpha, true).await.unwrap();
    runtime.set_enabled(&beta, true).await.unwrap();
    for info in runtime.list_info() {
        assert!(
            info.last_error.is_none(),
            "{}: {:?}",
            info.name,
            info.last_error
        );
    }
    assert!(runtime.has_hook(HookKind::PreSend, None));

    let result = runtime
        .run_request_chain(
            HookKind::PreSend,
            WireHook::PreSend,
            None,
            input_request(),
            true,
        )
        .await;
    assert!(result.changed);
    assert_eq!(result.contributors, vec!["alpha", "beta"]);
    assert_eq!(
        result.value.headers.get("x-order").map(String::as_str),
        Some("AB")
    );

    let (alpha_log, _) = runtime.output(&alpha, None);
    let alpha_text: String = alpha_log
        .iter()
        .map(|entry| entry.message.as_str())
        .collect();
    assert!(alpha_text.contains("prev=dingdong/0"), "{alpha_text}");
    assert!(alpha_text.contains("next=beta/20"), "{alpha_text}");
    let (beta_log, _) = runtime.output(&beta, None);
    let beta_text: String = beta_log
        .iter()
        .map(|entry| entry.message.as_str())
        .collect();
    assert!(beta_text.contains("prev=alpha/10"), "{beta_text}");
    assert!(beta_text.contains("next=dingdong/1000000"), "{beta_text}");
    assert!(beta_text.contains("order=A"), "{beta_text}");
}

#[tokio::test]
async fn timed_out_plugin_fails_open_and_chain_continues() {
    let temp = tempfile::tempdir().unwrap();
    let runtime = PluginRuntime::new(&temp.path().join("config"), sink()).unwrap();
    let sleepy = add_plugin(
        &runtime,
        temp.path(),
        "sleepy",
        10,
        r#"["preSend"]"#,
        50,
        r#"
import "time"

func onRequest(req *Request, scope string, chain *ChainInfo) *RequestMod {
    time.Sleep(5 * time.Second)
    return nil
}
"#,
    );
    let beta = add_plugin(
        &runtime,
        temp.path(),
        "beta",
        20,
        r#"["preSend"]"#,
        2000,
        &APPEND_SOURCE.replace("SUFFIX", "\"B\""),
    );
    runtime.set_enabled(&sleepy, true).await.unwrap();
    runtime.set_enabled(&beta, true).await.unwrap();

    let result = runtime
        .run_request_chain(
            HookKind::PreSend,
            WireHook::PreSend,
            None,
            input_request(),
            true,
        )
        .await;
    assert!(result.changed);
    assert_eq!(result.contributors, vec!["beta"]);
    assert_eq!(
        result.value.headers.get("x-order").map(String::as_str),
        Some("B")
    );
    let (logs, _) = runtime.output(&sleepy, None);
    let text: String = logs.iter().map(|entry| entry.message.as_str()).collect();
    assert!(text.contains("timed out"), "{text}");
}

#[tokio::test]
async fn config_push_reaches_running_plugin() {
    let temp = tempfile::tempdir().unwrap();
    let runtime = PluginRuntime::new(&temp.path().join("config"), sink()).unwrap();
    let id = add_plugin(
        &runtime,
        temp.path(),
        "cfg",
        500,
        r#"["lifecycle"]"#,
        2000,
        r#"
func onLoad(cfg json.RawMessage) error {
    logf("load config=%s", string(cfg))
    return nil
}

func onConfigChanged(cfg json.RawMessage) {
    logf("changed config=%s", string(cfg))
}
"#,
    );
    runtime.set_enabled(&id, true).await.unwrap();
    runtime
        .set_config(&id, &serde_json::json!({"token": "abc"}))
        .await
        .unwrap();
    tokio::time::sleep(std::time::Duration::from_millis(200)).await;
    let (logs, _) = runtime.output(&id, None);
    let text: String = logs.iter().map(|entry| entry.message.as_str()).collect();
    assert!(text.contains("load config={}"), "{text}");
    assert!(
        text.contains("changed config={\"token\":\"abc\"}"),
        "{text}"
    );
}

fn history_item(id: i64, body: &str) -> crate::filter_script::HistoryItem {
    use base64::Engine;
    crate::filter_script::HistoryItem {
        id,
        request_body: base64::engine::general_purpose::STANDARD.encode(body),
        ..Default::default()
    }
}

#[tokio::test]
async fn passive_analysis_reports_findings_and_skips_clean_items() {
    let temp = tempfile::tempdir().unwrap();
    let runtime = PluginRuntime::new(&temp.path().join("config"), sink()).unwrap();
    let id = add_plugin(
        &runtime,
        temp.path(),
        "scan",
        500,
        r#"["passive"]"#,
        2000,
        r#"
import "strings"

func analyze(item *HistoryItem) *Finding {
    if strings.Contains(string(item.RequestBody), "token") {
        return &Finding{Severity: "high", Title: "token leak", Detail: "found token in body"}
    }
    return nil
}
"#,
    );
    runtime.set_enabled(&id, true).await.unwrap();
    for info in runtime.list_info() {
        assert!(
            info.last_error.is_none(),
            "{}: {:?}",
            info.name,
            info.last_error
        );
    }

    let items = vec![history_item(1, "hello"), history_item(2, "my token=abc")];
    let result = runtime.run_passive(&id, &items).await.unwrap();
    assert_eq!(result.scanned, 2);
    assert_eq!(result.findings.len(), 1);
    assert_eq!(result.findings[0].id, 2);
    assert_eq!(result.findings[0].severity, "high");
    assert!(result.errors.is_empty());
}

#[tokio::test]
async fn plugin_info_exposes_ui_icon_and_config_schema() {
    let temp = tempfile::tempdir().unwrap();
    let runtime = PluginRuntime::new(&temp.path().join("config"), sink()).unwrap();
    let dir = temp.path().join("with-ui");
    fs::create_dir_all(dir.join("ui")).unwrap();
    fs::write(dir.join("ui/index.html"), "<html></html>").unwrap();
    fs::write(
        dir.join("plugin.yaml"),
        "name: with-ui\nversion: \"1.0.0\"\nhooks: [preSend]\nui:\n  entry: ui/index.html\n  icon: bug\nconfigSchema:\n  properties:\n    headerValue:\n      type: string\n",
    )
    .unwrap();
    fs::write(
        dir.join("main.go"),
        "func onRequest(req *Request, scope string, chain *ChainInfo) *RequestMod { return nil }\nfunc onAction(action string, payload []byte) any { return nil }\n",
    )
    .unwrap();

    let info = runtime.add_plugin(&dir).unwrap();
    assert!(info.has_ui);
    assert_eq!(info.icon.as_deref(), Some("bug"));
    let schema = info.config_schema.expect("config schema should be exposed");
    assert!(schema.get("properties").is_some());
}

const MULTI_FILE_ENTRY: &str = r#"
func onAction(action string, payload []byte) any {
    if action == "ping" {
        return map[string]any{"ok": true, "data": multiFileValue()}
    }
    return map[string]any{"ok": false, "error": "unsupported action: " + action}
}
"#;

const MULTI_FILE_HELPER: &str =
    "package main\n\nfunc multiFileValue() string { return \"multi-file-ok\" }\n";

#[tokio::test]
async fn companion_go_files_compile_and_are_callable() {
    let temp = tempfile::tempdir().unwrap();
    let runtime = PluginRuntime::new(&temp.path().join("config"), sink()).unwrap();
    let dir = temp.path().join("multi");
    fs::create_dir_all(&dir).unwrap();
    fs::write(
        dir.join("plugin.yaml"),
        "name: multi\nversion: \"1.0.0\"\nhooks: [lifecycle]\nfiles: [helper.go]\nactions:\n  - id: ping\n    title: Ping\n",
    )
    .unwrap();
    fs::write(dir.join("main.go"), MULTI_FILE_ENTRY).unwrap();
    fs::write(dir.join("helper.go"), MULTI_FILE_HELPER).unwrap();

    let id = runtime.add_plugin(&dir).unwrap().id;
    runtime.set_enabled(&id, true).await.unwrap();
    let value = runtime
        .call_action(&id, "ping", serde_json::json!({}))
        .await
        .unwrap();
    assert_eq!(value["data"], "multi-file-ok");
    runtime.set_enabled(&id, false).await.unwrap();
}
