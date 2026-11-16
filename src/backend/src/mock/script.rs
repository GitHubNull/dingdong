//! Mock Go 脚本：一次性执行，用户只实现 `handle`；编译复用 filter_script 的哈希缓存。

use std::collections::HashMap;
use std::path::Path;
use std::process::Stdio;
use std::sync::atomic::AtomicBool;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWriteExt};
use tokio::process::Command;

use crate::filter_script::ensure_binary;
use crate::mock::model::MAX_RESPONSE_BODY_BYTES;

const PROTOCOL_SALT: &str = "dingdong-go-mock-v1";
const MAX_OUTPUT_BYTES: usize = 4 * 1024 * 1024;

pub struct ScriptRequest<'a> {
    pub method: &'a str,
    pub url: &'a str,
    pub headers: &'a HashMap<String, String>,
    pub body: &'a [u8],
}

#[derive(Debug)]
pub struct ScriptOutput {
    pub status: u16,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
    pub stderr: String,
    pub duration_ms: u64,
}

#[derive(Serialize)]
struct WireRequest {
    method: String,
    url: String,
    headers: HashMap<String, String>,
    #[serde(rename = "bodyBase64")]
    body_base64: String,
}

#[derive(Deserialize)]
struct WireResponse {
    #[serde(default)]
    status: i64,
    #[serde(default)]
    headers: HashMap<String, String>,
    #[serde(default, rename = "bodyBase64")]
    body_base64: String,
    #[serde(default)]
    error: String,
    #[serde(default)]
    stack: String,
}

pub async fn run(
    cache_dir: &Path,
    source: &str,
    request: &ScriptRequest<'_>,
    timeout: Duration,
) -> Result<ScriptOutput, String> {
    let rendered = render_runner(source);
    let cancel = AtomicBool::new(false);
    let binary = ensure_binary(cache_dir, &rendered, PROTOCOL_SALT, &cancel).await?;
    let input = serde_json::to_vec(&WireRequest {
        method: request.method.to_string(),
        url: request.url.to_string(),
        headers: request.headers.clone(),
        body_base64: STANDARD.encode(request.body),
    })
    .map_err(|error| format!("序列化脚本输入失败: {error}"))?;

    let started = Instant::now();
    let output = run_process(&binary, &input, timeout).await?;
    let duration_ms = started.elapsed().as_millis() as u64;
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if !output.status.success() {
        return Err(format!(
            "脚本进程退出码 {:?}{}",
            output.status.code(),
            suffix(&stderr)
        ));
    }
    let wire: WireResponse = serde_json::from_slice(&output.stdout)
        .map_err(|error| format!("解析脚本输出失败: {error}{}", suffix(&stderr)))?;
    if !wire.error.trim().is_empty() || !wire.stack.trim().is_empty() {
        return Err(format!("{}{}", wire.error, suffix(&wire.stack)));
    }
    let status = if wire.status == 0 { 200 } else { wire.status };
    if !(100..=599).contains(&status) {
        return Err(format!("脚本返回的状态码 {status} 无效"));
    }
    let body = STANDARD
        .decode(&wire.body_base64)
        .map_err(|error| format!("脚本响应正文 Base64 无效: {error}"))?;
    if body.len() > MAX_RESPONSE_BODY_BYTES {
        return Err(format!(
            "脚本响应正文超过 {} MiB",
            MAX_RESPONSE_BODY_BYTES / (1024 * 1024)
        ));
    }
    Ok(ScriptOutput {
        status: status as u16,
        headers: wire.headers,
        body,
        stderr,
        duration_ms,
    })
}

fn suffix(detail: &str) -> String {
    if detail.trim().is_empty() {
        String::new()
    } else {
        format!("\n{detail}")
    }
}

struct ProcessOutput {
    status: std::process::ExitStatus,
    stdout: Vec<u8>,
    stderr: Vec<u8>,
}

async fn run_process(
    binary: &Path,
    input: &[u8],
    timeout: Duration,
) -> Result<ProcessOutput, String> {
    let mut child = Command::new(binary)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .map_err(|error| format!("启动 Mock 脚本失败: {error}"))?;
    let stdout = read_limited(child.stdout.take().expect("piped stdout"), "stdout");
    let stderr = read_limited(child.stderr.take().expect("piped stderr"), "stderr");
    let writer = {
        let input = input.to_vec();
        let mut stdin = child.stdin.take().expect("piped stdin");
        tokio::spawn(async move {
            let _ = stdin.write_all(&input).await;
        })
    };
    let status = match tokio::time::timeout(timeout, child.wait()).await {
        Ok(Ok(status)) => status,
        Ok(Err(error)) => return Err(format!("等待 Mock 脚本失败: {error}")),
        Err(_) => {
            let _ = child.kill().await;
            let _ = child.wait().await;
            return Err(format!("Mock 脚本执行超过 {} ms", timeout.as_millis()));
        }
    };
    let stdout = join(stdout).await?;
    let stderr = join(stderr).await?;
    let _ = writer.await;
    Ok(ProcessOutput {
        status,
        stdout,
        stderr,
    })
}

fn read_limited<R>(
    reader: R,
    stream: &'static str,
) -> tokio::task::JoinHandle<Result<Vec<u8>, String>>
where
    R: AsyncRead + Unpin + Send + 'static,
{
    tokio::spawn(async move {
        let mut bytes = Vec::new();
        reader
            .take((MAX_OUTPUT_BYTES + 1) as u64)
            .read_to_end(&mut bytes)
            .await
            .map_err(|error| format!("读取脚本 {stream} 失败: {error}"))?;
        if bytes.len() > MAX_OUTPUT_BYTES {
            return Err(format!("脚本 {stream} 超过 4 MiB 上限"));
        }
        Ok(bytes)
    })
}

async fn join(handle: tokio::task::JoinHandle<Result<Vec<u8>, String>>) -> Result<Vec<u8>, String> {
    handle
        .await
        .map_err(|error| format!("脚本输出任务失败: {error}"))?
}

pub fn render_runner(source: &str) -> String {
    let mut rendered = String::with_capacity(PREFIX.len() + source.len() + SUFFIX.len() + 2);
    rendered.push_str(PREFIX);
    rendered.push_str(source);
    if !source.ends_with('\n') {
        rendered.push('\n');
    }
    rendered.push_str(SUFFIX);
    rendered
}

const PREFIX: &str = r#"package main

import (
    "bytes"
    "crypto/hmac"
    "crypto/md5"
    "crypto/sha256"
    "encoding/base64"
    "encoding/json"
    "fmt"
    "net/url"
    "os"
    "regexp"
    "runtime/debug"
    "sort"
    "strconv"
    "strings"
    "time"
)

var (
    _ = bytes.NewBuffer
    _ = hmac.New
    _ = md5.New
    _ = sha256.New
    _ = base64.StdEncoding
    _ = url.Parse
    _ = regexp.Compile
    _ = sort.Strings
    _ = strconv.Itoa
    _ = strings.TrimSpace
    _ = time.Now
)

"#;

const SUFFIX: &str = r#"
type MockRequest struct {
    Method  string            `json:"method"`
    URL     string            `json:"url"`
    Headers map[string]string `json:"headers"`
    Body    []byte            `json:"bodyBase64"`
}

type MockResponse struct {
    Status  int               `json:"status"`
    Headers map[string]string `json:"headers"`
    Body    []byte            `json:"body"`
}

type wireResponse struct {
    Status  int               `json:"status,omitempty"`
    Headers map[string]string `json:"headers,omitempty"`
    Body    []byte            `json:"bodyBase64,omitempty"`
    Error   string            `json:"error,omitempty"`
    Stack   string            `json:"stack,omitempty"`
}

var failureStack string

func safeHandle(request *MockRequest) (response *MockResponse, err error) {
    defer func() {
        if recovered := recover(); recovered != nil {
            err = fmt.Errorf("panic: %v", recovered)
            failureStack = string(debug.Stack())
        }
    }()
    return handle(request)
}

func writeFailure(message, stack string) {
    if stack == "" {
        stack = failureStack
    }
    _ = json.NewEncoder(os.Stdout).Encode(wireResponse{Status: 500, Error: message, Stack: stack})
}

func main() {
    var request MockRequest
    if err := json.NewDecoder(os.Stdin).Decode(&request); err != nil {
        writeFailure(fmt.Sprintf("解析 Mock 请求失败: %v", err), "")
        return
    }
    response, err := safeHandle(&request)
    if err != nil {
        writeFailure(err.Error(), "")
        return
    }
    if response == nil {
        writeFailure("handle 返回了空响应", "")
        return
    }
    status := response.Status
    if status == 0 {
        status = 200
    }
    _ = json.NewEncoder(os.Stdout).Encode(wireResponse{
        Status:  status,
        Headers: response.Headers,
        Body:    response.Body,
    })
}
"#;

#[cfg(test)]
#[path = "script_tests.rs"]
mod tests;
