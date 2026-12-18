//! 自定义 Go 脚本节点：一次性进程，stdin/stdout 单 JSON；编译复用 filter_script 哈希缓存。

use std::path::Path;
use std::sync::atomic::AtomicBool;
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::filter_script::ensure_binary_files;

use super::context::ExecContext;
use super::model::{GoScriptDef, Node};
use super::ports::HookMessage;

const PROTOCOL_SALT: &str = "dingdong-go-pipeline-v1";
pub const MAX_SCRIPT_BYTES: usize = 128 * 1024;

#[derive(Serialize)]
struct WireInput {
    hook: String,
    direction: String,
    method: String,
    url: String,
    #[serde(rename = "statusCode")]
    status_code: u16,
    headers: std::collections::BTreeMap<String, String>,
    #[serde(rename = "bodyBase64")]
    body_base64: String,
    vars: std::collections::BTreeMap<String, String>,
    params: serde_json::Map<String, serde_json::Value>,
}

#[derive(Debug, Default, Deserialize)]
pub struct WireOutput {
    #[serde(default, rename = "bodyBase64")]
    pub body_base64: Option<String>,
    #[serde(default)]
    pub headers: Option<std::collections::BTreeMap<String, String>>,
    #[serde(default, rename = "setVars")]
    pub set_vars: Option<std::collections::BTreeMap<String, String>>,
    #[serde(default)]
    pub error: Option<String>,
    #[serde(default)]
    pub stack: Option<String>,
    #[serde(default)]
    pub log: Option<String>,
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

pub async fn compile_script(
    cache_dir: &Path,
    script: &GoScriptDef,
) -> Result<std::path::PathBuf, String> {
    if script.source.trim().is_empty() {
        return Err("Go 脚本不能为空".to_string());
    }
    if script.source.len() > MAX_SCRIPT_BYTES {
        return Err(format!("Go 脚本超过 {} KiB 上限", MAX_SCRIPT_BYTES / 1024));
    }
    let rendered = render_runner(&script.source);
    let extra: Vec<(String, String)> = script
        .files
        .iter()
        .map(|file| (file.name.clone(), file.content.clone()))
        .collect();
    let cancel = AtomicBool::new(false);
    ensure_binary_files(cache_dir, &rendered, &extra, PROTOCOL_SALT, &cancel).await
}

/// 执行脚本节点；返回是否改动了报文。
pub async fn run(
    cache_dir: &Path,
    script: &GoScriptDef,
    node: &Node,
    hook: super::model::HookPoint,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
    timeout: Duration,
) -> Result<bool, String> {
    let binary = compile_script(cache_dir, script).await?;
    use base64::Engine;
    let input = serde_json::to_vec(&WireInput {
        hook: super::model::hook_label(hook).to_string(),
        direction: format!("{:?}", message.direction).to_lowercase(),
        method: message.method.clone(),
        url: message.url.clone(),
        status_code: message.status_code,
        headers: message.headers.clone(),
        body_base64: base64::engine::general_purpose::STANDARD.encode(&message.body),
        vars: ctx
            .vars()
            .iter()
            .map(|(key, value)| (key.clone(), value.clone()))
            .collect(),
        params: node.params.clone(),
    })
    .map_err(|error| format!("序列化脚本输入失败: {error}"))?;

    let cancel = AtomicBool::new(false);
    let mut command = tokio::process::Command::new(&binary);
    let output = crate::filter_script::execute(
        &mut command,
        Some(input),
        &cancel,
        timeout,
        "流水线 Go 节点",
    )
    .await
    .map_err(|error| format!("脚本执行失败: {error}"))?;
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if !output.status.success() {
        return Err(format!(
            "脚本进程退出码 {:?}{}",
            output.status.code(),
            if stderr.is_empty() {
                String::new()
            } else {
                format!(": {stderr}")
            }
        ));
    }
    let wire: WireOutput = serde_json::from_slice(&output.stdout)
        .map_err(|error| format!("解析脚本输出失败: {error}"))?;
    if let Some(error) = wire
        .error
        .as_deref()
        .map(str::trim)
        .filter(|e| !e.is_empty())
    {
        let stack = wire.stack.as_deref().unwrap_or_default();
        return Err(if stack.is_empty() {
            error.to_string()
        } else {
            format!("{error}\n{stack}")
        });
    }
    let mut changed = false;
    if let Some(body_base64) = wire.body_base64 {
        message.body = base64::engine::general_purpose::STANDARD
            .decode(body_base64.trim())
            .map_err(|error| format!("脚本返回 bodyBase64 非法: {error}"))?;
        changed = true;
    }
    if let Some(headers) = wire.headers {
        for (name, value) in headers {
            super::ports::set_header(&mut message.headers, &name, value);
        }
        changed = true;
    }
    if let Some(vars) = wire.set_vars {
        for (name, value) in vars {
            ctx.set(&name, value);
        }
    }
    if let Some(log) = wire.log.as_deref().map(str::trim).filter(|l| !l.is_empty()) {
        tracing::debug!(script = %script.name, %log, "流水线 Go 节点日志");
    }
    Ok(changed)
}

const PREFIX: &str = r#"package main

import (
    "bytes"
    "crypto/aes"
    "crypto/cipher"
    "crypto/hmac"
    "crypto/md5"
    "crypto/rand"
    "crypto/rsa"
    "crypto/sha1"
    "crypto/sha256"
    "crypto/x509"
    "encoding/base64"
    "encoding/hex"
    "encoding/json"
    "encoding/pem"
    "encoding/xml"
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
    _ = aes.NewCipher
    _ = cipher.NewCBCEncrypter
    _ = hmac.New
    _ = md5.New
    _ = rand.Reader
    _ = rsa.EncryptPKCS1v15
    _ = sha1.New
    _ = sha256.New
    _ = x509.ParsePKCS1PublicKey
    _ = base64.StdEncoding
    _ = hex.EncodeToString
    _ = pem.Decode
    _ = xml.Marshal
    _ = url.Parse
    _ = regexp.Compile
    _ = sort.Strings
    _ = strconv.Itoa
    _ = strings.TrimSpace
    _ = time.Now
)

"#;

const SUFFIX: &str = r#"
type NodeInput struct {
    Hook       string                 `json:"hook"`
    Direction  string                 `json:"direction"`
    Method     string                 `json:"method"`
    URL        string                 `json:"url"`
    StatusCode uint16                 `json:"statusCode"`
    Headers    map[string]string      `json:"headers"`
    BodyBase64 string                 `json:"bodyBase64"`
    Vars       map[string]string      `json:"vars"`
    Params     map[string]interface{} `json:"params"`
}

type NodeOutput struct {
    BodyBase64 string            `json:"bodyBase64,omitempty"`
    Headers    map[string]string `json:"headers,omitempty"`
    SetVars    map[string]string `json:"setVars,omitempty"`
    Error      string            `json:"error,omitempty"`
    Stack      string            `json:"stack,omitempty"`
    Log        string            `json:"log,omitempty"`
}

func (in *NodeInput) Body() ([]byte, error) {
    return base64.StdEncoding.DecodeString(in.BodyBase64)
}

func (out *NodeOutput) SetBody(body []byte) {
    out.BodyBase64 = base64.StdEncoding.EncodeToString(body)
}

var failureStack string

func safeTransform(in *NodeInput) (out *NodeOutput, err error) {
    defer func() {
        if recovered := recover(); recovered != nil {
            err = fmt.Errorf("panic: %v", recovered)
            failureStack = string(debug.Stack())
        }
    }()
    return transform(in)
}

func writeFailure(message, stack string) {
    if stack == "" {
        stack = failureStack
    }
    _ = json.NewEncoder(os.Stdout).Encode(NodeOutput{Error: message, Stack: stack})
}

func main() {
    var in NodeInput
    if err := json.NewDecoder(os.Stdin).Decode(&in); err != nil {
        writeFailure(fmt.Sprintf("解析节点输入失败: %v", err), "")
        return
    }
    out, err := safeTransform(&in)
    if err != nil {
        writeFailure(err.Error(), "")
        return
    }
    if out == nil {
        out = &NodeOutput{}
    }
    _ = json.NewEncoder(os.Stdout).Encode(out)
}
"#;

#[cfg(test)]
#[path = "go_node_tests.rs"]
mod tests;
