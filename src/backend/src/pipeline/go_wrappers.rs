//! Go 运行器模板：goScript 与 function 节点共享的标准库预导入与脚手架常量。
//! goScript 的 PREFIX/SUFFIX 自 go_node.rs 原样搬迁，渲染源必须保持逐字节兼容
//!（缓存哈希与既有测试锁定）。

/// goScript 运行器前缀（package + 预导入 + 防未使用占位）。
pub const GO_SCRIPT_PREFIX: &str = r#"package main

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

/// goScript 运行器后缀（输入输出协议 + panic 兜底 + main）。
pub const GO_SCRIPT_SUFFIX: &str = r#"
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
