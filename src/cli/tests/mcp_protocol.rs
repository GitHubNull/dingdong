//! Integration tests for the MCP stdio protocol layer (mock bridge, no HTTP).

use dingdong_cli::error::CliError;
use dingdong_cli::mcp::{
    run, Bridge, Server, ServerConfig, INVALID_PARAMS, METHOD_NOT_FOUND, PARSE_ERROR,
    PROTOCOL_VERSION,
};
use serde_json::{json, Value};

struct MockBridge;
impl Bridge for MockBridge {
    async fn capabilities(&self) -> Result<Value, CliError> {
        Ok(json!({"version": 1, "commands": [
            {"name": "get_status", "category": "system", "summary": "状态", "argsExample": "{}"},
            {"name": "fail_cmd", "category": "system", "summary": "失败", "argsExample": "{}"},
        ]}))
    }
    async fn invoke(&self, name: &str, _args: Value) -> Result<Value, CliError> {
        if name == "fail_cmd" {
            return Err(CliError::server("boom", "it broke"));
        }
        Ok(json!({"echo": name}))
    }
    async fn events_tail(&self, seconds: u64, _filter: Vec<String>) -> Result<Value, CliError> {
        Ok(json!({"events": [], "seconds": seconds}))
    }
}
fn server() -> Server<MockBridge> {
    Server::new(MockBridge, ServerConfig::default())
}
async fn roundtrip<T: Bridge>(server: &Server<T>, lines: &str) -> Vec<Value> {
    let reader = tokio::io::BufReader::new(lines.as_bytes());
    let mut output: Vec<u8> = Vec::new();
    run(server, reader, &mut output).await.unwrap();
    String::from_utf8(output)
        .unwrap()
        .lines()
        .map(|line| serde_json::from_str(line).unwrap())
        .collect()
}
#[tokio::test]
async fn initialize_and_ping() {
    let responses = roundtrip(
        &server(),
        "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{}}\n\
         {\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"ping\"}\n\
         {\"jsonrpc\":\"2.0\",\"method\":\"notifications/initialized\"}\n",
    )
    .await;
    assert_eq!(responses.len(), 2);
    assert_eq!(
        responses[0]["result"]["protocolVersion"],
        json!(PROTOCOL_VERSION)
    );
    assert_eq!(responses[0]["result"]["serverInfo"]["name"], "dingdong-mcp");
    assert_eq!(responses[1]["result"], json!({}));
}
#[tokio::test]
async fn tools_list_includes_capabilities_and_events_tail() {
    let responses = roundtrip(
        &server(),
        "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/list\"}\n",
    )
    .await;
    let tools = responses[0]["result"]["tools"].as_array().unwrap();
    assert_eq!(tools.len(), 3);
    assert!(tools.iter().any(|tool| tool["name"] == "get_status"));
    assert!(tools.iter().any(|tool| tool["name"] == "events_tail"));
}
#[tokio::test]
async fn tools_call_success_and_business_error() {
    let responses = roundtrip(
        &server(),
        "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"get_status\",\"arguments\":{}}}\n\
         {\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"fail_cmd\"}}\n\
         {\"jsonrpc\":\"2.0\",\"id\":3,\"method\":\"tools/call\",\"params\":{\"name\":\"nope\"}}\n",
    )
    .await;
    assert_eq!(responses[0]["result"]["isError"], json!(false));
    assert_eq!(
        responses[0]["result"]["structuredContent"]["echo"],
        json!("get_status")
    );
    assert_eq!(responses[1]["result"]["isError"], json!(true));
    assert!(responses[1]["result"]["content"][0]["text"]
        .as_str()
        .unwrap()
        .contains("boom: it broke"));
    assert_eq!(responses[2]["error"]["code"], json!(INVALID_PARAMS));
}
#[tokio::test]
async fn unknown_method_and_parse_error() {
    let responses = roundtrip(
        &server(),
        "not json\n{\"jsonrpc\":\"2.0\",\"id\":9,\"method\":\"resources/list\"}\n",
    )
    .await;
    assert_eq!(responses[0]["error"]["code"], json!(PARSE_ERROR));
    assert_eq!(responses[1]["error"]["code"], json!(METHOD_NOT_FOUND));
}
#[tokio::test]
async fn truncates_large_results() {
    struct BigBridge;
    impl Bridge for BigBridge {
        async fn capabilities(&self) -> Result<Value, CliError> {
            Ok(
                json!({"commands": [{"name": "big", "category": "x", "summary": "s", "argsExample": "{}"}]}),
            )
        }
        async fn invoke(&self, _name: &str, _args: Value) -> Result<Value, CliError> {
            Ok(json!({"blob": "x".repeat(10_000)}))
        }
        async fn events_tail(&self, _s: u64, _f: Vec<String>) -> Result<Value, CliError> {
            Ok(json!({"events": []}))
        }
    }
    let config = ServerConfig {
        max_result_bytes: 512,
        events: false,
        ..ServerConfig::default()
    };
    let server = Server::new(BigBridge, config);
    let responses = roundtrip(
        &server,
        "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"big\"}}\n",
    )
    .await;
    let text = responses[0]["result"]["content"][0]["text"]
        .as_str()
        .unwrap();
    assert!(text.contains("[truncated, total="));
}
