//! 环境变量 Go 脚本：一次性执行，用户只实现 `generate`；编译复用 filter_script 的哈希缓存。

use std::path::Path;
use std::process::Stdio;
use std::sync::atomic::AtomicBool;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWriteExt};
use tokio::process::Command;

use crate::filter_script::ensure_binary;

use super::model::EnvVariable;

const PROTOCOL_SALT: &str = "dingdong-go-environment-v1";
const MAX_OUTPUT_BYTES: usize = 4 * 1024 * 1024;
pub const MAX_SCRIPT_BYTES: usize = 128 * 1024;
pub const SCRIPT_TIMEOUT: Duration = Duration::from_secs(10);

// Go 侧输出为 {value, error, stack}，值不超过 4 MiB 输出上限即可。
const MAX_VALUE_BYTES: usize = 1024 * 1024;

#[derive(Debug, Clone)]
pub struct ScriptOutput {
    pub value: String,
    pub stderr: String,
    pub duration_ms: u64,
}

#[derive(Serialize)]
struct WireRequest {
    name: String,
    value: String,
    #[serde(rename = "defaultValue")]
    default_value: String,
    length: u32,
    description: String,
}

#[derive(Deserialize)]
struct WireResponse {
    #[serde(default)]
    value: String,
    #[serde(default)]
    error: String,
    #[serde(default)]
    stack: String,
}

pub async fn run(
    cache_dir: &Path,
    source: &str,
    variable: &EnvVariable,
    timeout: Duration,
) -> Result<ScriptOutput, String> {
    if source.trim().is_empty() {
        return Err("Go 脚本不能为空".to_string());
    }
    if source.len() > MAX_SCRIPT_BYTES {
        return Err(format!("Go 脚本超过 {} KiB 上限", MAX_SCRIPT_BYTES / 1024));
    }
    let rendered = render_runner(source);
    let cancel = AtomicBool::new(false);
    let binary = ensure_binary(cache_dir, &rendered, PROTOCOL_SALT, &cancel).await?;
    let input = serde_json::to_vec(&WireRequest {
        name: variable.name.clone(),
        value: variable.value.clone(),
        default_value: variable.default_value.clone(),
        length: variable.length,
        description: variable.description.clone(),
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
    if !wire.error.trim().is_empty() {
        return Err(format!("{}{}", wire.error, suffix(&wire.stack)));
    }
    if !wire.stack.trim().is_empty() {
        return Err(wire.stack);
    }
    if wire.value.len() > MAX_VALUE_BYTES {
        return Err(format!(
            "脚本返回值超过 {} MiB 上限",
            MAX_VALUE_BYTES / (1024 * 1024)
        ));
    }
    Ok(ScriptOutput {
        value: wire.value,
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
        .map_err(|error| format!("启动环境变量脚本失败: {error}"))?;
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
        Ok(Err(error)) => return Err(format!("等待环境变量脚本失败: {error}")),
        Err(_) => {
            let _ = child.kill().await;
            let _ = child.wait().await;
            return Err(format!("环境变量脚本执行超过 {} ms", timeout.as_millis()));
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
    "crypto/sha1"
    "crypto/sha256"
    "encoding/base64"
    "encoding/hex"
    "encoding/json"
    "encoding/xml"
    "fmt"
    "math/rand"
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
    _ = sha1.New
    _ = sha256.New
    _ = base64.StdEncoding
    _ = hex.EncodeToString
    _ = xml.Marshal
    _ = rand.Intn
    _ = url.Parse
    _ = regexp.Compile
    _ = sort.Strings
    _ = strconv.Itoa
    _ = strings.TrimSpace
    _ = time.Now
)

"#;

const SUFFIX: &str = r#"
type EnvVar struct {
    Name         string `json:"name"`
    Value        string `json:"value"`
    DefaultValue string `json:"defaultValue"`
    Length       int    `json:"length"`
    Description  string `json:"description"`
}

type wireResponse struct {
    Value string `json:"value,omitempty"`
    Error string `json:"error,omitempty"`
    Stack string `json:"stack,omitempty"`
}

var failureStack string

func safeGenerate(variable *EnvVar) (value string, err error) {
    defer func() {
        if recovered := recover(); recovered != nil {
            err = fmt.Errorf("panic: %v", recovered)
            failureStack = string(debug.Stack())
        }
    }()
    return generate(variable)
}

func writeFailure(message, stack string) {
    if stack == "" {
        stack = failureStack
    }
    _ = json.NewEncoder(os.Stdout).Encode(wireResponse{Error: message, Stack: stack})
}

func main() {
    var variable EnvVar
    if err := json.NewDecoder(os.Stdin).Decode(&variable); err != nil {
        writeFailure(fmt.Sprintf("解析环境变量输入失败: %v", err), "")
        return
    }
    value, err := safeGenerate(&variable)
    if err != nil {
        writeFailure(err.Error(), "")
        return
    }
    _ = json.NewEncoder(os.Stdout).Encode(wireResponse{Value: value})
}
"#;

#[cfg(test)]
#[path = "script_tests.rs"]
mod tests;
