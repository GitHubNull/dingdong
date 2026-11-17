// 高并发测试脚本宿主（固定胶水）：编译进用户 Attack() 脚本，经 stdin/stdout JSONL
// 与 Rust 引擎交互。生命周期：读 init 帧 → 按并发数起 VU 协程各跑 Attack() →
// 读响应帧分发回调 → stdin EOF（引擎停止）后退出。
package main

import (
	"bufio"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"sync"
	"sync/atomic"

	"hammer/hammer"
)

// stdoutFrame 是脚本 → Rust 的一行 JSON。
type stdoutFrame struct {
	Type        string   `json:"type"`
	ID          int64    `json:"id,omitempty"`
	VU          int      `json:"vu,omitempty"`
	Iteration   int      `json:"iteration,omitempty"`
	Level       int      `json:"level,omitempty"`
	Message     string   `json:"message,omitempty"`
	IssueType   string   `json:"issueType,omitempty"`
	MarkColor   string   `json:"markColor,omitempty"`
	MarkNote    string   `json:"markNote,omitempty"`
	RawRequest  string   `json:"rawRequest,omitempty"`
	RawResponse string   `json:"rawResponse,omitempty"`
	Method      string   `json:"method,omitempty"`
	URL         string   `json:"url,omitempty"`
	Headers     []string `json:"headers,omitempty"`
	BodyBase64  string   `json:"bodyBase64,omitempty"`
	Raw         string   `json:"raw,omitempty"`
	HasCallback bool     `json:"hasCallback,omitempty"`
}

// responseFrame 是 Rust → 脚本的响应帧。
type responseFrame struct {
	Type        string            `json:"type"`
	ID          int64             `json:"id"`
	StatusCode  int               `json:"statusCode"`
	Headers     map[string]string `json:"headers"`
	BodyBase64  string            `json:"bodyBase64"`
	RawResponse string            `json:"rawResponse"`
	Error       string            `json:"error"`
	VU          int               `json:"vu"`
	Iteration   int               `json:"iteration"`
}

// initFrame 是 Rust 在 spawn 后写入 stdin 的首帧。
type initFrame struct {
	Type        string   `json:"type"`
	Concurrency int      `json:"concurrency"`
	Method      string   `json:"method"`
	URL         string   `json:"url"`
	Headers     []string `json:"headers"`
	BodyBase64  string   `json:"bodyBase64"`
	Raw         string   `json:"raw"`
}

type scriptHost struct {
	mu      sync.Mutex
	writer  *bufio.Writer
	pending map[int64]hammer.Callback
	nextID  int64
}

func (h *scriptHost) emit(frame stdoutFrame) {
	line, err := json.Marshal(frame)
	if err != nil {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	fmt.Fprintln(h.writer, string(line))
	_ = h.writer.Flush()
}

func (h *scriptHost) Queue(req *hammer.Request, cb hammer.Callback) {
	id := atomic.AddInt64(&h.nextID, 1)
	if cb != nil {
		h.mu.Lock()
		h.pending[id] = cb
		h.mu.Unlock()
	}
	headers := make([]string, 0, len(req.Headers)*2)
	for k, vals := range req.Headers {
		for _, v := range vals {
			headers = append(headers, k, v)
		}
	}
	h.emit(stdoutFrame{
		Type:        "queue",
		ID:          id,
		Method:      req.Method,
		URL:         req.URL,
		Headers:     headers,
		BodyBase64:  base64.StdEncoding.EncodeToString(req.Body),
		Raw:         req.Raw,
		HasCallback: cb != nil,
	})
}

func (h *scriptHost) Log(level int, msg string) {
	h.emit(stdoutFrame{Type: "log", Level: level, Message: msg})
}

func (h *scriptHost) Issue(issueType string, resp *hammer.Response) {
	frame := stdoutFrame{Type: "issue", IssueType: issueType}
	if resp != nil {
		frame.MarkColor = resp.MarkColor
		frame.MarkNote = resp.MarkNote
		frame.RawRequest = resp.RawRequest
		frame.RawResponse = resp.RawResponse
	}
	h.emit(frame)
}

func (h *scriptHost) dispatch(frame responseFrame, registry *hammer.VuRegistry) {
	h.mu.Lock()
	cb, ok := h.pending[frame.ID]
	if ok {
		delete(h.pending, frame.ID)
	}
	h.mu.Unlock()
	if !ok {
		return
	}
	body, _ := base64.StdEncoding.DecodeString(frame.BodyBase64)
	resp := &hammer.Response{
		StatusCode:  frame.StatusCode,
		Headers:     slicesOf(frame.Headers),
		Body:        body,
		RawResponse: frame.RawResponse,
	}
	defer func() {
		if r := recover(); r != nil {
			hostLog(3, fmt.Sprintf("callback panic: %v", r))
		}
	}()
	// 注入 VU 上下文，让回调内 hammer.VuIndex()/Iteration() 与原版语义一致。
	registry.Enter(frame.VU)
	defer registry.Leave()
	registry.SetIteration(frame.Iteration)
	cb(resp)
	if resp.MarkColor != "" || resp.MarkNote != "" {
		h.emit(stdoutFrame{
			Type:      "mark",
			ID:        frame.ID,
			MarkColor: resp.MarkColor,
			MarkNote:  resp.MarkNote,
		})
	}
}

func hostLog(level int, msg string) {
	fmt.Fprintf(os.Stderr, "[hammer-script] %s\n", msg)
	_ = level
}

func main() {
	stdin := bufio.NewReader(os.Stdin)
	first, err := stdin.ReadString('\n')
	if err != nil {
		hostLog(3, fmt.Sprintf("missing init frame: %v", err))
		os.Exit(1)
	}
	var init initFrame
	if err := json.Unmarshal([]byte(strings.TrimSpace(first)), &init); err != nil || init.Type != "init" {
		hostLog(3, fmt.Sprintf("invalid init frame: %v", err))
		os.Exit(1)
	}
	base := &hammer.Request{
		Method:  init.Method,
		URL:     init.URL,
		Headers: map[string][]string{},
		Raw:     init.Raw,
	}
	for i := 0; i+1 < len(init.Headers); i += 2 {
		base.Headers[init.Headers[i]] = append(base.Headers[init.Headers[i]], init.Headers[i+1])
	}
	body, _ := base64.StdEncoding.DecodeString(init.BodyBase64)
	base.Body = body

	host := &scriptHost{
		writer:  bufio.NewWriter(os.Stdout),
		pending: make(map[int64]hammer.Callback),
	}
	registry := hammer.NewVuRegistry()
	hammer.Bind(host, base, registry)

	var wg sync.WaitGroup
	for vu := 1; vu <= init.Concurrency; vu++ {
		vu := vu
		wg.Add(1)
		go func() {
			defer wg.Done()
			defer func() {
				if r := recover(); r != nil {
					hostLog(3, fmt.Sprintf("VU-%d Attack panic: %v", vu, r))
				}
			}()
			registry.Enter(vu)
			defer registry.Leave()
			Attack()
			host.emit(stdoutFrame{Type: "vuDone"})
		}()
	}

	// 等全部 VU 的 Attack() 返回后通知 Rust（引擎随后关闭入队端）。
	go func() {
		wg.Wait()
		host.emit(stdoutFrame{Type: "scriptDone"})
	}()

	// 响应分发循环：直到 Rust 关闭 stdin（引擎停止、结果全部回传）。
	for {
		line, err := stdin.ReadString('\n')
		if err != nil {
			break
		}
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			continue
		}
		var frame responseFrame
		if err := json.Unmarshal([]byte(trimmed), &frame); err != nil {
			hostLog(3, fmt.Sprintf("invalid response frame: %v", err))
			continue
		}
		host.dispatch(frame, registry)
	}
}

func slicesOf(headers map[string]string) map[string][]string {
	out := make(map[string][]string, len(headers))
	for k, v := range headers {
		out[k] = []string{v}
	}
	return out
}
