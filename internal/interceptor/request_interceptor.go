package interceptor

import (
	"errors"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"

	"goditing-wails/internal/models"
	"goditing-wails/internal/storage"
	"goditing-wails/internal/utils/logger"
)

type RequestInterceptor struct {
	storage   *storage.SQLiteStorage
	projectID int64
	sessionID int64

	// stateMu 保护拦截开关、拦截队列、规则集与回调
	stateMu          sync.RWMutex
	interceptEnabled bool
	interceptQueue   map[string]*models.InterceptedRequest
	interceptRules   *models.InterceptRuleSet

	onRequestCaptured  func(*models.Request)
	onResponseCaptured func(*models.Response)

	// mappingMu 保护请求-响应匹配表；匹配需要原子删除，故使用互斥锁
	mappingMu                   sync.Mutex
	requestMapping              map[requestKey]int64
	mappingSeq                  uint64
	requestsSinceMappingCleanup uint64
	mappingTTL                  time.Duration
	mappingCleanupInterval      uint64
}

func NewRequestInterceptor(storage *storage.SQLiteStorage, projectID, sessionID int64) *RequestInterceptor {
	return &RequestInterceptor{
		storage:                storage,
		projectID:              projectID,
		sessionID:              sessionID,
		interceptEnabled:       false,
		interceptQueue:         make(map[string]*models.InterceptedRequest),
		interceptRules:         &models.InterceptRuleSet{Rules: []models.InterceptRule{}},
		requestMapping:         make(map[requestKey]int64),
		mappingTTL:             defaultMappingTTL,
		mappingCleanupInterval: defaultMappingCleanupInterval,
	}
}

type interceptorSnapshot struct {
	enabled            bool
	rules              []models.InterceptRule
	projectID          int64
	onRequestCaptured  func(*models.Request)
	onResponseCaptured func(*models.Response)
}

func (i *RequestInterceptor) snapshotState() interceptorSnapshot {
	i.stateMu.RLock()
	defer i.stateMu.RUnlock()

	snapshot := interceptorSnapshot{
		enabled:            i.interceptEnabled,
		projectID:          i.projectID,
		onRequestCaptured:  i.onRequestCaptured,
		onResponseCaptured: i.onResponseCaptured,
	}
	if i.interceptRules != nil {
		snapshot.rules = append([]models.InterceptRule(nil), i.interceptRules.Rules...)
	}
	return snapshot
}

// SetIPCCallbacks 设置IPC广播回调函数，替代WebSocket广播
func (i *RequestInterceptor) SetIPCCallbacks(onRequestCaptured func(*models.Request), onResponseCaptured func(*models.Response)) {
	i.stateMu.Lock()
	i.onRequestCaptured = onRequestCaptured
	i.onResponseCaptured = onResponseCaptured
	i.stateMu.Unlock()
	logger.Info("IPC broadcast callbacks configured for request interceptor")
}

func (i *RequestInterceptor) InterceptRequest(req *http.Request, body []byte) error {
	start := time.Now()

	// 过滤掉本地API请求，避免递归捕获
	if i.shouldSkipRequest(req) {
		return nil
	}

	snapshot := i.snapshotState()

	// 检查是否需要拦截
	if snapshot.enabled && shouldInterceptByRules(snapshot.rules, req) {
		return i.handleInterceptedRequest(req, body)
	}

	// Create request model
	request := &models.Request{
		ProjectID:   snapshot.projectID,
		Method:      req.Method,
		URL:         req.URL.String(),
		Host:        req.URL.Host,
		Path:        req.URL.Path,
		Query:       req.URL.RawQuery,
		Headers:     make(map[string]string),
		Body:        body,
		ContentType: req.Header.Get("Content-Type"),
		Timestamp:   start,
	}

	// Convert headers to map
	for key, values := range req.Header {
		if len(values) > 0 {
			request.Headers[key] = strings.Join(values, ", ")
		}
	}

	// Store request in database
	if err := i.storage.CreateRequest(request); err != nil {
		logger.Error("Failed to store request", map[string]interface{}{"error": err.Error()})
		return fmt.Errorf("failed to store request: %w", err)
	}

	i.registerRequestMapping(req, start, request.ID)

	// Broadcast new request via IPC (替代WebSocket)
	if snapshot.onRequestCaptured != nil {
		snapshot.onRequestCaptured(request)
	}

	logger.Info("Request intercepted and stored", map[string]interface{}{
		"method":     request.Method,
		"url":        request.URL,
		"request_id": request.ID,
	})

	return nil
}

// InterceptRequestWithResult is the enhanced version that can return modified requests
func (i *RequestInterceptor) InterceptRequestWithResult(req *http.Request, body []byte) *models.InterceptResult {
	// Use the existing logic but return InterceptResult for modifications
	err := i.InterceptRequest(req, body)
	if err != nil {
		if strings.Contains(err.Error(), "request dropped by user") {
			return &models.InterceptResult{Action: "drop", ModifiedRequest: nil, Error: nil}
		}
		return &models.InterceptResult{Action: "forward", ModifiedRequest: nil, Error: err}
	}

	return &models.InterceptResult{Action: "forward", ModifiedRequest: nil, Error: nil}
}

func (i *RequestInterceptor) InterceptResponse(req *http.Request, resp *http.Response, body []byte) error {
	start := time.Now()

	// 过滤掉本地API请求，避免递归捕获
	if i.shouldSkipRequest(req) {
		return nil
	}

	snapshot := i.snapshotState()

	matchingRequest, err := i.resolveMatchingRequest(req, snapshot.projectID)
	if err != nil {
		if errors.Is(err, errNoMatchingRequest) {
			logger.Warn("No matching request found for response", map[string]interface{}{
				"method": req.Method,
				"url":    req.URL.String(),
			})
		}
		return err
	}
	matchingRequestID := matchingRequest.ID

	// Calculate response duration
	duration := time.Since(matchingRequest.Timestamp).Milliseconds()

	// Create response model
	response := &models.Response{
		RequestID:   matchingRequestID,
		StatusCode:  resp.StatusCode,
		Status:      resp.Status,
		Headers:     make(map[string]string),
		Body:        body,
		ContentType: resp.Header.Get("Content-Type"),
		Size:        int64(len(body)),
		Duration:    duration,
		Timestamp:   start,
	}

	// Convert headers to map
	for key, values := range resp.Header {
		if len(values) > 0 {
			response.Headers[key] = strings.Join(values, ", ")
		}
	}

	// Debug log for response headers capture
	logger.Debug("Response headers captured", map[string]interface{}{
		"requestId":            matchingRequestID,
		"url":                  req.URL.String(),
		"responseHeadersCount": len(response.Headers),
		"responseHeaders":      response.Headers,
		"statusCode":           resp.StatusCode,
	})

	// Store response in database
	if err := i.storage.CreateResponse(response); err != nil {
		logger.Error("Failed to store response", map[string]interface{}{"error": err.Error()})
		return fmt.Errorf("failed to store response: %w", err)
	}

	// Broadcast new response via IPC (替代WebSocket)
	if snapshot.onResponseCaptured != nil {
		snapshot.onResponseCaptured(response)
	}

	logger.Info("Response intercepted and stored", map[string]interface{}{
		"status_code": response.StatusCode,
		"request_id":  response.RequestID,
		"response_id": response.ID,
		"duration":    duration,
	})

	return nil
}

func (i *RequestInterceptor) SetProjectID(projectID int64) {
	i.stateMu.Lock()
	i.projectID = projectID
	i.stateMu.Unlock()
}

func (i *RequestInterceptor) SetSessionID(sessionID int64) {
	i.stateMu.Lock()
	i.sessionID = sessionID
	i.stateMu.Unlock()
}

// shouldSkipRequest 判断是否应该跳过这个请求的拦截
func (i *RequestInterceptor) shouldSkipRequest(req *http.Request) bool {
	host := req.URL.Host
	path := req.URL.Path

	// 添加调试日志
	logger.Debug("🔍 检查是否应该跳过请求", map[string]interface{}{
		"host": host,
		"path": path,
		"url":  req.URL.String(),
	})

	// 跳过本地API服务器的请求 (8889端口) - 更严格的匹配
	if host == "127.0.0.1:8889" || host == "localhost:8889" || strings.HasSuffix(host, ":8889") {
		logger.Debug("⏭️ 跳过本地API服务器请求", map[string]interface{}{"host": host})
		return true
	}

	// 跳过所有本地回环地址的请求
	if strings.HasPrefix(host, "127.0.0.1") || strings.HasPrefix(host, "localhost") {
		logger.Debug("⏭️ 跳过本地回环地址请求", map[string]interface{}{"host": host})
		return true
	}

	// 跳过WebSocket连接
	if strings.Contains(path, "/api/v1/ws") || req.Header.Get("Upgrade") == "websocket" {
		logger.Debug("⏭️ 跳过WebSocket请求", map[string]interface{}{"path": path})
		return true
	}

	// 跳过前端开发服务器的请求
	if strings.Contains(host, ":5173") || strings.Contains(host, ":3000") {
		logger.Debug("⏭️ 跳过前端开发服务器请求", map[string]interface{}{"host": host})
		return true
	}

	// 特殊处理8080端口 - 只允许特定的测试服务器
	if strings.Contains(host, ":8080") {
		if strings.Contains(host, "192.168.31.169:8080") {
			logger.Debug("✅ 允许测试服务器请求", map[string]interface{}{"host": host})
			return false
		} else {
			logger.Debug("⏭️ 跳过其他8080端口请求", map[string]interface{}{"host": host})
			return true
		}
	}

	logger.Debug("✅ 允许请求", map[string]interface{}{"host": host})
	return false
}
