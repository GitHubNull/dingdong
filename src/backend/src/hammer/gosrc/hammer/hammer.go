// Package hammer 是高并发测试脚本的引擎 API。
// 对标 TurboHammer hammer.*：Queue 把请求写入 Rust 引擎；回调由宿主按响应帧分发；
// VuIndex/Iteration 用 goroutine 本地上下文（宿主在回调触发前注入）。
package hammer

import (
	"bufio"
	"bytes"
	"crypto/md5"
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"math/big"
	"net/url"
	"os"
	"runtime"
	"strings"
	"sync"
)

// Request 是解析后的 HTTP 请求报文（对标 TurboHammer engine.Request）。
type Request struct {
	Method  string
	URL     string
	Headers map[string][]string
	Body    []byte
	Raw     string
}

// Response 是引擎回传的响应（对标 TurboHammer engine.Response）。
type Response struct {
	StatusCode  int
	Headers     map[string][]string
	Body        []byte
	RawRequest  string
	RawResponse string
	MarkColor   string
	MarkNote    string
}

// Callback 在每请求响应到达时调用；可设置 MarkColor/MarkNote 并继续 Queue。
type Callback func(*Response)

// Host 是胶水 main.go 注入的宿主能力（Queue/Log/Issue 经 stdin/stdout JSONL 与 Rust 引擎交互）。
type Host interface {
	Queue(req *Request, cb Callback)
	Log(level int, msg string)
	Issue(issueType string, resp *Response)
}

var (
	hostMu      sync.RWMutex
	host        Host
	baseRequest *Request
	vuRegistry  *VuRegistry
)

// Bind 由宿主在运行 Attack 前注入（每 VU 协程共享同一宿主实例）。
func Bind(h Host, base *Request, registry *VuRegistry) {
	hostMu.Lock()
	defer hostMu.Unlock()
	host = h
	baseRequest = base
	vuRegistry = registry
}

// SetConcurrency/SetPipeline/SetTimeout/SetBlast/SetBlastDelay：
// 引擎配置由 Rust 在启动前从脚本源码正则提取，脚本内调用仅作声明（与原版"仅启动前生效"一致）。
func SetConcurrency(n int)                 {}
func SetPipeline(n int)                    {}
func SetTimeout(ms int)                    {}
func SetBlast(b bool)                      {}
func SetBlastDelay(ms int)                 {}

// BaseRequest 返回基础请求的深拷贝（对标 engine.BaseRequest().Clone()）。
func BaseRequest() *Request {
	hostMu.RLock()
	defer hostMu.RUnlock()
	if baseRequest == nil {
		return nil
	}
	return baseRequest.Clone()
}

// Queue 排队发送请求；callback 为 nil 时仅记录结果行。
func Queue(req *Request, callback Callback) {
	hostMu.RLock()
	h := host
	hostMu.RUnlock()
	if h == nil || req == nil {
		return
	}
	h.Queue(req, callback)
}

// VuIndex 返回当前 VU 编号；非 VU/回调 goroutine 返回 -1。
func VuIndex() int {
	hostMu.RLock()
	registry := vuRegistry
	hostMu.RUnlock()
	if registry == nil {
		return -1
	}
	return registry.VuIndex()
}

// Iteration 返回当前 VU 已处理的请求计数；未知 goroutine 返回 -1。
func Iteration() int {
	hostMu.RLock()
	registry := vuRegistry
	hostMu.RUnlock()
	if registry == nil {
		return -1
	}
	return registry.Iteration()
}

// Log 输出脚本日志（level: 0=DEBUG 1=INFO 2=WARN 3=ERROR）。
func Log(msg string, level int) {
	hostMu.RLock()
	h := host
	hostMu.RUnlock()
	if h != nil {
		h.Log(level, msg)
	}
}

// MarkIssue 标记异常类型；去重与事件推送由 Rust 侧负责。
func MarkIssue(issueType string, resp *Response) {
	hostMu.RLock()
	h := host
	hostMu.RUnlock()
	if h != nil {
		h.Issue(issueType, resp)
	}
}

// ReplaceMarker 替换 raw 中的占位符并重解析（对标 Request.ReplaceMarker）。
func ReplaceMarker(req *Request, marker, value string) error {
	if req == nil {
		return fmt.Errorf("request is nil")
	}
	return req.ReplaceMarker(marker, value)
}

// Clone 深拷贝请求。
func (r *Request) Clone() *Request {
	clone := &Request{
		Method:  r.Method,
		URL:     r.URL,
		Headers: make(map[string][]string, len(r.Headers)),
		Body:    make([]byte, len(r.Body)),
		Raw:     r.Raw,
	}
	for k, v := range r.Headers {
		clone.Headers[k] = make([]string, len(v))
		copy(clone.Headers[k], v)
	}
	copy(clone.Body, r.Body)
	return clone
}

// UpdateRaw 字段变更后回写 Raw，确保引擎发送修改后的报文。
func (r *Request) UpdateRaw() {
	r.Raw = r.ToString()
}

// SetHeader 覆盖同名头（大小写不敏感，保留其他头）。
func (r *Request) SetHeader(k, v string) {
	for key := range r.Headers {
		if strings.EqualFold(key, k) {
			delete(r.Headers, key)
		}
	}
	r.Headers[k] = []string{v}
}

// SetParameter set 语义设置 URL 查询参数。
func (r *Request) SetParameter(k, v string) {
	idx := strings.Index(r.URL, "?")
	var base, query string
	if idx >= 0 {
		base, query = r.URL[:idx], r.URL[idx+1:]
	} else {
		base = r.URL
	}
	params, _ := url.ParseQuery(query)
	params.Set(k, v)
	r.URL = base + "?" + params.Encode()
}

// SetBody 设置正文。
func (r *Request) SetBody(b []byte) {
	r.Body = make([]byte, len(b))
	copy(r.Body, b)
}

// ReplaceMarker 替换 raw 中全部占位符并重新解析（占位符形如 #__THM_xxx__）。
func (r *Request) ReplaceMarker(marker, value string) error {
	if marker == "" {
		return fmt.Errorf("marker cannot be empty")
	}
	modified := strings.ReplaceAll(r.Raw, marker, value)
	if modified == r.Raw {
		return nil
	}
	parsed, err := ParseRequest(modified)
	if err != nil {
		return fmt.Errorf("marker replacement produced invalid HTTP request: %w", err)
	}
	r.Raw = modified
	r.Method = parsed.Method
	r.URL = parsed.URL
	r.Headers = parsed.Headers
	r.Body = parsed.Body
	return nil
}

// GetURL 返回请求 URL。
func (r *Request) GetURL() string { return r.URL }

// GetMethod 返回 HTTP 方法。
func (r *Request) GetMethod() string { return r.Method }

// ToString 由字段回建原始报文。
func (r *Request) ToString() string {
	var buf bytes.Buffer
	fmt.Fprintf(&buf, "%s %s HTTP/1.1\r\n", r.Method, r.URL)
	for k, vals := range r.Headers {
		for _, v := range vals {
			fmt.Fprintf(&buf, "%s: %s\r\n", k, v)
		}
	}
	buf.WriteString("\r\n")
	if len(r.Body) > 0 {
		buf.Write(r.Body)
	}
	return buf.String()
}

// ParseRequest 解析原始 HTTP 请求报文（对标 engine.ParseRequest）。
func ParseRequest(raw string) (*Request, error) {
	r := &Request{Raw: raw, Headers: make(map[string][]string)}
	reader := bufio.NewReader(strings.NewReader(raw))
	requestLine, err := reader.ReadString('\n')
	if err != nil {
		return nil, fmt.Errorf("failed to read request line: %w", err)
	}
	parts := strings.SplitN(strings.TrimSpace(requestLine), " ", 3)
	if len(parts) < 2 {
		return nil, fmt.Errorf("invalid request line: %s", strings.TrimSpace(requestLine))
	}
	r.Method = parts[0]
	r.URL = parts[1]
	for {
		line, err := reader.ReadString('\n')
		if err != nil {
			break
		}
		line = strings.TrimSpace(line)
		if line == "" {
			break
		}
		colon := strings.Index(line, ":")
		if colon < 0 {
			continue
		}
		key := strings.TrimSpace(line[:colon])
		value := strings.TrimSpace(line[colon+1:])
		r.Headers[key] = append(r.Headers[key], value)
	}
	var body bytes.Buffer
	for {
		b, err := reader.ReadByte()
		if err != nil {
			break
		}
		body.WriteByte(b)
	}
	r.Body = body.Bytes()
	return r, nil
}

// RandomString 生成长度 n 的随机字母数字串。
func RandomString(n int) string {
	const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
	result := make([]byte, n)
	for i := range result {
		num, err := rand.Int(rand.Reader, big.NewInt(int64(len(charset))))
		if err != nil {
			result[i] = charset[0]
			continue
		}
		result[i] = charset[num.Int64()]
	}
	return string(result)
}

// Base64Encode 标准 Base64 编码。
func Base64Encode(s string) string {
	return base64.StdEncoding.EncodeToString([]byte(s))
}

// MD5 返回十六进制 MD5。
func MD5(s string) string {
	sum := md5.Sum([]byte(s))
	return fmt.Sprintf("%x", sum)
}

// LoadDictionary 读取字典文件，返回去空行的内容。
func LoadDictionary(path string) ([]string, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("failed to read dictionary file %s: %w", path, err)
	}
	var result []string
	for _, line := range strings.Split(string(data), "\n") {
		line = strings.TrimSpace(line)
		if line != "" {
			result = append(result, line)
		}
	}
	return result, nil
}

// vuContext 是单个 goroutine 的 VU 身份。
type vuContext struct {
	vu        int
	iteration int
}

// VuRegistry 维护 goroutine → VU 上下文（对标 engine.vuCtxs）。
type VuRegistry struct {
	mu   sync.RWMutex
	ctxs map[int64]*vuContext
}

// NewVuRegistry 创建空注册表。
func NewVuRegistry() *VuRegistry {
	return &VuRegistry{ctxs: make(map[int64]*vuContext)}
}

// Enter 注册当前 goroutine 为指定 VU。
func (r *VuRegistry) Enter(vu int) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.ctxs[goroutineID()] = &vuContext{vu: vu}
}

// Leave 注销当前 goroutine 的 VU 上下文。
func (r *VuRegistry) Leave() {
	r.mu.Lock()
	defer r.mu.Unlock()
	delete(r.ctxs, goroutineID())
}

// SetIteration 更新当前 goroutine 的迭代计数（宿主在分发回调前调用）。
func (r *VuRegistry) SetIteration(iteration int) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if ctx, ok := r.ctxs[goroutineID()]; ok {
		ctx.iteration = iteration
	}
}

// VuIndex 返回当前 goroutine 的 VU 编号。
func (r *VuRegistry) VuIndex() int {
	r.mu.RLock()
	defer r.mu.RUnlock()
	if ctx, ok := r.ctxs[goroutineID()]; ok {
		return ctx.vu
	}
	return -1
}

// Iteration 返回当前 goroutine 的迭代计数。
func (r *VuRegistry) Iteration() int {
	r.mu.RLock()
	defer r.mu.RUnlock()
	if ctx, ok := r.ctxs[goroutineID()]; ok {
		return ctx.iteration
	}
	return -1
}

// goroutineID 用 runtime.Stack 解析当前 goroutine ID（对标 engine.goroutineID）。
func goroutineID() int64 {
	var buf [64]byte
	n := runtime.Stack(buf[:], false)
	s := string(buf[:n])
	s = strings.TrimPrefix(s, "goroutine ")
	if idx := strings.IndexByte(s, ' '); idx >= 0 {
		var id int64
		if _, err := fmt.Sscanf(s[:idx], "%d", &id); err == nil {
			return id
		}
	}
	return -1
}
