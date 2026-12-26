#![allow(dead_code)]

mod ws;
#[allow(unused_imports)]
pub use ws::*;

use std::collections::HashMap;
use std::path::Path;
use std::process::Stdio;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::process::Command;

#[derive(Debug, Clone)]
pub struct RecordedRequest {
    pub method: String,
    pub path: String,
    pub authorization: Option<String>,
    pub name: Option<String>,
    pub args: Option<Value>,
}

#[derive(Debug, Clone)]
pub struct HttpServerConfig {
    pub expected_token: Option<String>,
    pub auth_status: u16,
    pub commands: Vec<Value>,
}

impl HttpServerConfig {
    pub fn with_token(token: &str) -> Self {
        Self {
            expected_token: Some(token.to_string()),
            auth_status: 401,
            commands: default_commands(),
        }
    }

    pub fn public() -> Self {
        Self {
            expected_token: None,
            auth_status: 401,
            commands: default_commands(),
        }
    }
}

pub fn default_commands() -> Vec<Value> {
    vec![
        json!({"name":"zeta","category":"beta","summary":"Z","argsExample":"{}"}),
        json!({"name":"beta","category":"alpha","summary":"B","argsExample":"{}"}),
        json!({"name":"alpha","category":"alpha","summary":"A","argsExample":"{}"}),
        json!({"name":"gamma","category":"beta","summary":"G","argsExample":"{}"}),
    ]
}

struct HttpState {
    config: HttpServerConfig,
    recorded: Arc<Mutex<Vec<RecordedRequest>>>,
}

pub struct HttpTestServer {
    pub endpoint: String,
    pub recorded: Arc<Mutex<Vec<RecordedRequest>>>,
}

impl HttpTestServer {
    pub fn requests(&self) -> Vec<RecordedRequest> {
        self.recorded.lock().unwrap().clone()
    }

    pub fn last_request(&self) -> RecordedRequest {
        self.recorded
            .lock()
            .unwrap()
            .last()
            .cloned()
            .expect("no request recorded")
    }

    pub fn port(&self) -> u16 {
        self.endpoint
            .rsplit(':')
            .next()
            .expect("port in endpoint")
            .parse()
            .expect("numeric port")
    }
}

pub async fn start_http_server(config: HttpServerConfig) -> HttpTestServer {
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind http test server");
    let addr = listener.local_addr().expect("local addr");
    let recorded = Arc::new(Mutex::new(Vec::new()));
    let state = Arc::new(HttpState {
        config,
        recorded: recorded.clone(),
    });
    tokio::spawn(async move {
        loop {
            let Ok((stream, _)) = listener.accept().await else {
                break;
            };
            let state = state.clone();
            tokio::spawn(async move {
                handle_http(stream, state).await;
            });
        }
    });
    HttpTestServer {
        endpoint: format!("http://{addr}"),
        recorded,
    }
}

fn find_subslice(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack
        .windows(needle.len())
        .position(|window| window == needle)
}

async fn read_http_request(
    stream: &mut TcpStream,
) -> Option<(String, String, HashMap<String, String>, Vec<u8>)> {
    let mut buf = Vec::new();
    let mut chunk = [0_u8; 2048];
    let header_end = loop {
        let n = stream.read(&mut chunk).await.ok()?;
        if n == 0 {
            return None;
        }
        buf.extend_from_slice(&chunk[..n]);
        if let Some(pos) = find_subslice(&buf, b"\r\n\r\n") {
            break pos;
        }
        if buf.len() > 128 * 1024 {
            return None;
        }
    };
    let head = String::from_utf8_lossy(&buf[..header_end]).into_owned();
    let mut lines = head.split("\r\n");
    let mut parts = lines.next().unwrap_or_default().split_whitespace();
    let method = parts.next()?.to_string();
    let path = parts.next()?.to_string();
    let mut headers = HashMap::new();
    for line in lines {
        if let Some((key, value)) = line.split_once(':') {
            headers.insert(key.trim().to_ascii_lowercase(), value.trim().to_string());
        }
    }
    let content_length = headers
        .get("content-length")
        .and_then(|value| value.parse::<usize>().ok())
        .unwrap_or(0);
    let body_start = header_end + 4;
    while buf.len() < body_start + content_length {
        let n = stream.read(&mut chunk).await.ok()?;
        if n == 0 {
            break;
        }
        buf.extend_from_slice(&chunk[..n]);
    }
    let end = (body_start + content_length).min(buf.len());
    Some((method, path, headers, buf[body_start..end].to_vec()))
}

async fn handle_http(mut stream: TcpStream, state: Arc<HttpState>) {
    let Some((method, path, headers, body)) = read_http_request(&mut stream).await else {
        return;
    };
    let parsed_body: Option<Value> = serde_json::from_slice(&body).ok();
    if path == "/invoke"
        && parsed_body
            .as_ref()
            .and_then(|value| value.get("name"))
            .and_then(Value::as_str)
            == Some("hang")
    {
        tokio::time::sleep(Duration::from_millis(1500)).await;
    }
    let (status, response_body) = respond(&state, &method, &path, &headers, parsed_body);
    let reason = match status {
        200 => "OK",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        422 => "Unprocessable Entity",
        500 => "Internal Server Error",
        _ => "OK",
    };
    let head = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        response_body.len()
    );
    let _ = stream.write_all(head.as_bytes()).await;
    let _ = stream.write_all(&response_body).await;
    let _ = stream.shutdown().await;
}

fn json_response(status: u16, value: &Value) -> (u16, Vec<u8>) {
    (
        status,
        serde_json::to_vec(value).expect("serialize response"),
    )
}

fn respond(
    state: &HttpState,
    method: &str,
    path: &str,
    headers: &HashMap<String, String>,
    parsed_body: Option<Value>,
) -> (u16, Vec<u8>) {
    let name = if path == "/invoke" {
        parsed_body
            .as_ref()
            .and_then(|value| value.get("name"))
            .and_then(Value::as_str)
            .map(str::to_string)
    } else {
        None
    };
    let args = if path == "/invoke" {
        parsed_body
            .as_ref()
            .and_then(|value| value.get("args"))
            .cloned()
    } else {
        None
    };
    state.recorded.lock().unwrap().push(RecordedRequest {
        method: method.to_string(),
        path: path.to_string(),
        authorization: headers.get("authorization").cloned(),
        name: name.clone(),
        args: args.clone(),
    });

    if path == "/capabilities" || path == "/invoke" {
        if let Some(expected) = &state.config.expected_token {
            let ok = headers
                .get("authorization")
                .map(|value| value == &format!("Bearer {expected}"))
                .unwrap_or(false);
            if !ok {
                let status = state.config.auth_status;
                let message = if status == 403 {
                    "forbidden"
                } else {
                    "unauthorized"
                };
                return json_response(status, &json!({ "error": message }));
            }
        }
    }

    match (method, path) {
        ("GET", "/capabilities") => {
            let value = json!({ "version": 1, "commands": state.config.commands.clone() });
            json_response(200, &value)
        }
        ("POST", "/invoke") => {
            let Some(name) = name else {
                return json_response(400, &json!({ "error": "missing name" }));
            };
            match name.as_str() {
                "get_app_version" => json_response(200, &json!("9.9.9")),
                "get_proxy_status" => json_response(200, &json!({"running": true, "port": 1421})),
                "get_system_info" => json_response(200, &json!({"platform": "linux"})),
                "get_intercept_status" => json_response(200, &json!({"enabled": false})),
                "get_project_info" => json_response(200, &json!({"name": "demo-project"})),
                "echo" => json_response(200, args.as_ref().unwrap_or(&json!({}))),
                "fail_422" => json_response(422, &json!({"error": "boom"})),
                "fail_structured" => json_response(
                    400,
                    &json!({"error": {"code": "custom_code", "message": "custom message"}}),
                ),
                "fail_text" => (500, b"internal exploded".to_vec()),
                "unsupported" => json_response(404, &json!({"error": "unsupported command"})),
                _ => json_response(
                    200,
                    &json!({"ok": true, "name": name, "args": args.unwrap_or(Value::Null)}),
                ),
            }
        }
        _ => json_response(404, &json!({ "error": "not found" })),
    }
}

#[derive(Debug)]
pub struct CliRun {
    pub status: i32,
    pub stdout: String,
    pub stderr: String,
}

impl CliRun {
    pub fn stdout_json(&self) -> Value {
        serde_json::from_str(&self.stdout).unwrap_or_else(|error| {
            panic!(
                "stdout is not JSON: {error}\nstdout: {}\nstderr: {}",
                self.stdout, self.stderr
            )
        })
    }

    pub fn stderr_json(&self) -> Value {
        serde_json::from_str(self.stderr.trim()).unwrap_or_else(|error| {
            panic!(
                "stderr is not JSON: {error}\nstdout: {}\nstderr: {}",
                self.stdout, self.stderr
            )
        })
    }
}

pub async fn run_cli(
    cwd: &Path,
    args: &[&str],
    envs: &[(&str, &str)],
    stdin: Option<&str>,
) -> CliRun {
    let mut command = Command::new(env!("CARGO_BIN_EXE_dingdong-cli"));
    command.args(args).current_dir(cwd);
    for key in [
        "DINGDONG_CLI_ENDPOINT",
        "DINGDONG_CLI_TOKEN",
        "DINGDONG_CLI_TOKEN_FILE",
        "DINGDONG_CLI_BOOTSTRAP",
        "DINGDONG_DATA_DIR",
        "DINGDONG_WEB_DEBUG_CONFIG",
        "HTTP_PROXY",
        "HTTPS_PROXY",
        "ALL_PROXY",
        "http_proxy",
        "https_proxy",
        "all_proxy",
    ] {
        command.env_remove(key);
    }
    let has_data_dir = envs.iter().any(|(key, _)| *key == "DINGDONG_DATA_DIR");
    if !has_data_dir {
        command.env("DINGDONG_DATA_DIR", cwd.join("data"));
    }
    for (key, value) in envs {
        command.env(key, value);
    }
    if stdin.is_some() {
        command.stdin(Stdio::piped());
    } else {
        command.stdin(Stdio::null());
    }
    command.stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = command.spawn().expect("spawn dingdong-cli");
    if let Some(input) = stdin {
        let mut pipe = child.stdin.take().expect("stdin pipe");
        pipe.write_all(input.as_bytes()).await.expect("write stdin");
        drop(pipe);
    }
    let output = tokio::time::timeout(Duration::from_secs(15), child.wait_with_output())
        .await
        .expect("cli timed out")
        .expect("wait cli");
    CliRun {
        status: output.status.code().unwrap_or(-1),
        stdout: String::from_utf8_lossy(&output.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
    }
}
