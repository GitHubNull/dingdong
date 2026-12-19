//! function 节点：Go 内联函数（`func handle(msg *FnMessage) ([]FnOutput, error)`）。
//! 复用 filter_script 编译缓存与一次性子进程协议；批量输入一次进程处理全部帧。
//! 与 goScript 节点完全独立（独立 salt、独立协议），互不影响缓存。

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::atomic::AtomicBool;
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::filter_script::{ensure_binary_files, execute};

pub const PROTOCOL_SALT: &str = "dingdong-go-function-v1";
pub const MAX_FN_CODE_BYTES: usize = 64 * 1024;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FnMessage {
    pub payload_base64: String,
    pub payload_text: String,
    pub topic: String,
    pub headers: BTreeMap<String, String>,
    pub vars: BTreeMap<String, String>,
    pub method: String,
    pub url: String,
    pub status_code: u16,
    pub direction: String,
    pub part_index: usize,
    pub part_count: usize,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct FnOutput {
    #[serde(default)]
    pub port: u32,
    #[serde(default)]
    pub drop: bool,
    #[serde(default, rename = "payloadBase64")]
    pub payload_base64: Option<String>,
    #[serde(default)]
    pub headers: Option<BTreeMap<String, String>>,
    #[serde(default, rename = "setVars")]
    pub set_vars: Option<BTreeMap<String, String>>,
}

#[derive(Debug, Default, Deserialize)]
pub struct FnResult {
    #[serde(default)]
    pub outputs: Vec<FnOutput>,
    #[serde(default)]
    pub error: Option<String>,
    #[serde(default)]
    pub stack: Option<String>,
}

#[derive(Serialize)]
struct FnWireInput<'a> {
    messages: &'a [FnMessage],
}

#[derive(Deserialize)]
struct FnWireOutput {
    results: Vec<FnResult>,
}

pub fn render_runner(code: &str) -> String {
    let mut rendered = String::with_capacity(FN_PREFIX.len() + code.len() + FN_SUFFIX.len() + 2);
    rendered.push_str(FN_PREFIX);
    rendered.push_str(code);
    if !code.ends_with('\n') {
        rendered.push('\n');
    }
    rendered.push_str(FN_SUFFIX);
    rendered
}

pub async fn compile_code(cache_dir: &Path, code: &str) -> Result<std::path::PathBuf, String> {
    if code.trim().is_empty() {
        return Err("函数代码不能为空".to_string());
    }
    if code.len() > MAX_FN_CODE_BYTES {
        return Err(format!(
            "函数代码超过 {} KiB 上限",
            MAX_FN_CODE_BYTES / 1024
        ));
    }
    let rendered = render_runner(code);
    let cancel = AtomicBool::new(false);
    ensure_binary_files(cache_dir, &rendered, &[], PROTOCOL_SALT, &cancel).await
}

/// 批量执行：一次性子进程处理全部帧，`results[i]` 对应 `messages[i]`。
pub async fn run_batch(
    cache_dir: &Path,
    code: &str,
    messages: &[FnMessage],
    timeout: Duration,
) -> Result<Vec<FnResult>, String> {
    let binary = compile_code(cache_dir, code).await?;
    let input = serde_json::to_vec(&FnWireInput { messages })
        .map_err(|error| format!("序列化函数输入失败: {error}"))?;
    let cancel = AtomicBool::new(false);
    let mut command = tokio::process::Command::new(&binary);
    let output = execute(
        &mut command,
        Some(input),
        &cancel,
        timeout,
        "流水线 function 节点",
    )
    .await
    .map_err(|error| format!("函数执行失败: {error}"))?;
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if !output.status.success() {
        return Err(format!(
            "函数进程退出码 {:?}{}",
            output.status.code(),
            if stderr.is_empty() {
                String::new()
            } else {
                format!(": {stderr}")
            }
        ));
    }
    let wire: FnWireOutput = serde_json::from_slice(&output.stdout)
        .map_err(|error| format!("解析函数输出失败: {error}"))?;
    if wire.results.len() != messages.len() {
        return Err(format!(
            "函数输出帧数不匹配：期望 {}，实际 {}",
            messages.len(),
            wire.results.len()
        ));
    }
    Ok(wire.results)
}

const FN_PREFIX: &str = r#"package main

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

type FnMessage struct {
    PayloadBase64 string            `json:"payloadBase64"`
    PayloadText   string            `json:"payloadText"`
    Topic         string            `json:"topic"`
    Headers       map[string]string `json:"headers"`
    Vars          map[string]string `json:"vars"`
    Method        string            `json:"method"`
    URL           string            `json:"url"`
    StatusCode    uint16            `json:"statusCode"`
    Direction     string            `json:"direction"`
    PartIndex     int               `json:"partIndex"`
    PartCount     int               `json:"partCount"`
}

func (m *FnMessage) Payload() ([]byte, error) {
    return base64.StdEncoding.DecodeString(m.PayloadBase64)
}

type FnOutput struct {
    Port          int               `json:"port"`
    Drop          bool              `json:"drop,omitempty"`
    PayloadBase64 string            `json:"payloadBase64,omitempty"`
    Headers       map[string]string `json:"headers,omitempty"`
    SetVars       map[string]string `json:"setVars,omitempty"`
}

func (o *FnOutput) SetPayload(body []byte) {
    o.PayloadBase64 = base64.StdEncoding.EncodeToString(body)
}

type FnResult struct {
    Outputs []FnOutput `json:"outputs"`
    Error   string     `json:"error,omitempty"`
    Stack   string     `json:"stack,omitempty"`
}

type FnWireInput struct {
    Messages []*FnMessage `json:"messages"`
}

type FnWireOutput struct {
    Results []*FnResult `json:"results"`
}

func safeHandle(msg *FnMessage) (outputs []FnOutput, err error) {
    defer func() {
        if recovered := recover(); recovered != nil {
            err = fmt.Errorf("panic: %v\n%s", recovered, debug.Stack())
        }
    }()
    return handle(msg)
}

func writeFnFailure(message string) {
    _ = json.NewEncoder(os.Stdout).Encode(FnWireOutput{Results: []*FnResult{{Error: message}}})
}

func main() {
    var in FnWireInput
    if err := json.NewDecoder(os.Stdin).Decode(&in); err != nil {
        writeFnFailure(fmt.Sprintf("解析函数输入失败: %v", err))
        return
    }
    results := make([]*FnResult, 0, len(in.Messages))
    for _, msg := range in.Messages {
        outputs, err := safeHandle(msg)
        result := &FnResult{Outputs: outputs}
        if err != nil {
            result.Error = err.Error()
        }
        results = append(results, result)
    }
    _ = json.NewEncoder(os.Stdout).Encode(FnWireOutput{Results: results})
}
"#;

const FN_SUFFIX: &str = "";
