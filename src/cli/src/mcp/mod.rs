//! MCP stdio server (NDJSON JSON-RPC 2.0) wrapping the Dingdong bridge control plane.

pub mod bridge;
pub mod schema;

use serde_json::{json, Value};
use tokio::io::{AsyncBufRead, AsyncBufReadExt, AsyncWrite, AsyncWriteExt};

use crate::error::{CliError, ErrorKind};
use schema::{build_tools, events_tail_tool, ToolEntry};

pub const PROTOCOL_VERSION: &str = "2025-06-18";
pub const PARSE_ERROR: i64 = -32700;
pub const METHOD_NOT_FOUND: i64 = -32601;
pub const INVALID_PARAMS: i64 = -32602;

/// Static server configuration.
#[derive(Debug, Clone)]
pub struct ServerConfig {
    pub server_name: String,
    pub server_version: String,
    pub categories: Vec<String>,
    pub exclude: Vec<String>,
    pub max_result_bytes: usize,
    /// Expose the built-in `events_tail` tool (bridges with WS /events).
    pub events: bool,
}

impl Default for ServerConfig {
    fn default() -> Self {
        Self {
            server_name: "dingdong-mcp".to_string(),
            server_version: env!("CARGO_PKG_VERSION").to_string(),
            categories: Vec::new(),
            exclude: Vec::new(),
            max_result_bytes: 64 * 1024,
            events: true,
        }
    }
}

/// Bridge transport abstraction so the protocol layer is testable without HTTP.
pub trait Bridge {
    fn capabilities(&self) -> impl std::future::Future<Output = Result<Value, CliError>> + Send;
    fn invoke(
        &self,
        name: &str,
        args: Value,
    ) -> impl std::future::Future<Output = Result<Value, CliError>> + Send;
    fn events_tail(
        &self,
        seconds: u64,
        filter: Vec<String>,
    ) -> impl std::future::Future<Output = Result<Value, CliError>> + Send;
}

pub struct Server<B: Bridge> {
    bridge: B,
    config: ServerConfig,
    tools: tokio::sync::Mutex<Option<Vec<ToolEntry>>>,
}

impl<B: Bridge> Server<B> {
    pub fn new(bridge: B, config: ServerConfig) -> Self {
        Self {
            bridge,
            config,
            tools: tokio::sync::Mutex::new(None),
        }
    }

    async fn tools(&self) -> Result<Vec<ToolEntry>, CliError> {
        let mut cache = self.tools.lock().await;
        if let Some(entries) = cache.as_ref() {
            return Ok(entries.clone());
        }
        let catalog = self.bridge.capabilities().await?;
        let mut entries = build_tools(&catalog, &self.config.categories, &self.config.exclude);
        if self.config.events {
            entries.retain(|entry| entry.tool_name != "events_tail");
            entries.push(events_tail_tool());
        }
        *cache = Some(entries.clone());
        Ok(entries)
    }

    async fn handle(&self, request: &Value) -> Option<Value> {
        let id = request.get("id").cloned();
        let method = request.get("method").and_then(Value::as_str).unwrap_or("");
        let is_notification = id.is_none() || id == Some(Value::Null);
        if is_notification && method.starts_with("notifications/") {
            return None;
        }
        let id = id.unwrap_or(Value::Null);
        let result = match method {
            "initialize" => Ok(self.initialize_result()),
            "ping" => Ok(json!({})),
            "tools/list" => self
                .tools()
                .await
                .map(|entries| {
                    json!({ "tools": entries.iter().map(|entry| entry.definition.clone()).collect::<Vec<_>>() })
                })
                .map_err(|error| (-32603, error)),
            "tools/call" => match self.call_tool(request.get("params")).await {
                Ok(result) => Ok(result),
                Err((code, error)) => Err((code, error)),
            },
            _ => Err((
                METHOD_NOT_FOUND,
                CliError::server("method_not_found", format!("method not found: {method}")),
            )),
        };
        Some(match result {
            Ok(result) => json!({ "jsonrpc": "2.0", "id": id, "result": result }),
            Err((code, error)) => json!({
                "jsonrpc": "2.0",
                "id": id,
                "error": { "code": code, "message": format!("{}: {}", error.code, error.message) },
            }),
        })
    }

    fn initialize_result(&self) -> Value {
        json!({
            "protocolVersion": PROTOCOL_VERSION,
            "capabilities": { "tools": { "listChanged": false } },
            "serverInfo": { "name": self.config.server_name, "version": self.config.server_version },
            "instructions": "每个工具透传叮咚网桥的一条控制面命令；参数示例见工具描述，标有 [仅本机回环可调] 的工具在远程端点上会被拒绝。",
        })
    }

    async fn call_tool(&self, params: Option<&Value>) -> Result<Value, (i64, CliError)> {
        let params = params.cloned().unwrap_or(Value::Null);
        let name = params.get("name").and_then(Value::as_str).unwrap_or("");
        if name.is_empty() {
            return Err((
                INVALID_PARAMS,
                CliError::usage("tools/call requires a non-empty name"),
            ));
        }
        let arguments = match params.get("arguments") {
            None | Some(Value::Null) => json!({}),
            Some(value) if value.is_object() => value.clone(),
            Some(_) => {
                return Err((
                    INVALID_PARAMS,
                    CliError::usage("tools/call arguments must be a JSON object"),
                ))
            }
        };
        let entries = self.tools().await.map_err(|error| (-32000, error))?;
        let Some(entry) = entries.iter().find(|entry| entry.tool_name == name) else {
            return Err((
                INVALID_PARAMS,
                CliError::not_found("unknown_tool", format!("unknown tool: {name}")),
            ));
        };
        let outcome = if entry.tool_name == "events_tail" && entry.command_name.is_empty() {
            let seconds = arguments
                .get("seconds")
                .and_then(Value::as_u64)
                .unwrap_or(5)
                .clamp(1, 60);
            let filter = arguments
                .get("filter")
                .and_then(Value::as_array)
                .map(|items| {
                    items
                        .iter()
                        .filter_map(Value::as_str)
                        .map(str::to_string)
                        .collect()
                })
                .unwrap_or_default();
            self.bridge.events_tail(seconds, filter).await
        } else {
            self.bridge.invoke(&entry.command_name, arguments).await
        };
        Ok(match outcome {
            Ok(result) => {
                let text = self.render_result(&result);
                json!({
                    "content": [{ "type": "text", "text": text }],
                    "structuredContent": result,
                    "isError": false,
                })
            }
            Err(error) => {
                if error.kind == ErrorKind::Connection {
                    // 后端可能已重启并换了能力集：清工具缓存，下次 tools/list 重新拉取
                    *self.tools.lock().await = None;
                }
                json!({
                    "content": [{
                        "type": "text",
                        "text": format!("{}: {}", error.code, error.message),
                    }],
                    "isError": true,
                })
            }
        })
    }

    fn render_result(&self, result: &Value) -> String {
        let pretty = serde_json::to_string_pretty(result)
            .unwrap_or_else(|_| String::from("<serialization failed>"));
        let max = self.config.max_result_bytes;
        if pretty.len() <= max {
            return pretty;
        }
        let mut end = max;
        while !pretty.is_char_boundary(end) {
            end -= 1;
        }
        format!(
            "{}\n[truncated, total={} bytes]",
            &pretty[..end],
            pretty.len()
        )
    }
}

/// Run the NDJSON stdio loop until EOF on the reader.
pub async fn run<B, R, W>(server: &Server<B>, reader: R, mut writer: W) -> Result<(), CliError>
where
    B: Bridge,
    R: AsyncBufRead + Unpin,
    W: AsyncWrite + Unpin,
{
    let mut lines = reader.lines();
    loop {
        let line = lines.next_line().await.map_err(|error| {
            CliError::server("io_error", format!("failed to read stdin: {error}"))
        })?;
        let Some(line) = line else { return Ok(()) };
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let response = match serde_json::from_str::<Value>(trimmed) {
            Ok(request) => server.handle(&request).await,
            Err(error) => Some(json!({
                "jsonrpc": "2.0",
                "id": Value::Null,
                "error": { "code": PARSE_ERROR, "message": format!("parse error: {error}") },
            })),
        };
        if let Some(response) = response {
            let mut text = serde_json::to_string(&response).map_err(|error| {
                CliError::server(
                    "serialization_error",
                    format!("failed to serialize: {error}"),
                )
            })?;
            text.push('\n');
            writer.write_all(text.as_bytes()).await.map_err(|error| {
                CliError::server("io_error", format!("failed to write stdout: {error}"))
            })?;
            writer.flush().await.map_err(|error| {
                CliError::server("io_error", format!("failed to flush stdout: {error}"))
            })?;
        }
    }
}
