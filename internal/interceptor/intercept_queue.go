package interceptor

import (
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"goditing-wails/internal/models"
	"goditing-wails/internal/utils/logger"
)

const (
	interceptActionCancel  = "cancel"
	interceptedWaitTimeout = 30 * time.Second
)

// 拦截管理方法
func (i *RequestInterceptor) EnableIntercept() {
	i.stateMu.Lock()
	i.interceptEnabled = true
	i.stateMu.Unlock()
	logger.Info("Request interception enabled")
}

func (i *RequestInterceptor) DisableIntercept() {
	i.stateMu.Lock()
	i.interceptEnabled = false
	pending := make([]*models.InterceptedRequest, 0, len(i.interceptQueue))
	for id, intercepted := range i.interceptQueue {
		pending = append(pending, intercepted)
		delete(i.interceptQueue, id)
	}
	i.stateMu.Unlock()

	// 不关闭 channel：被移出队列的条目由取消动作唤醒，避免 send-on-closed-channel
	for _, intercepted := range pending {
		select {
		case intercepted.ResponseChan <- models.InterceptAction{Action: interceptActionCancel}:
		default:
		}
	}

	logger.Info("Request interception disabled")
}

func (i *RequestInterceptor) IsInterceptEnabled() bool {
	i.stateMu.RLock()
	defer i.stateMu.RUnlock()
	return i.interceptEnabled
}

func (i *RequestInterceptor) GetInterceptQueue() []*models.InterceptedRequest {
	i.stateMu.RLock()
	defer i.stateMu.RUnlock()

	queue := make([]*models.InterceptedRequest, 0, len(i.interceptQueue))
	for _, intercepted := range i.interceptQueue {
		queue = append(queue, cloneInterceptedRequest(intercepted))
	}
	return queue
}

func (i *RequestInterceptor) HandleInterceptedRequest(id string, action string) error {
	i.stateMu.Lock()
	intercepted, exists := i.interceptQueue[id]
	if exists {
		delete(i.interceptQueue, id)
	}
	i.stateMu.Unlock()

	if !exists {
		return fmt.Errorf("intercepted request not found: %s", id)
	}

	sendInterceptAction(intercepted, models.InterceptAction{Action: action})

	logger.Info("Intercepted request handled", map[string]interface{}{
		"id":     id,
		"action": action,
	})

	return nil
}

func (i *RequestInterceptor) handleInterceptedRequest(req *http.Request, body []byte) error {
	// 生成拦截请求ID
	interceptID := fmt.Sprintf("%d_%s_%s", time.Now().UnixNano(), req.Method, req.URL.Path)

	// 创建拦截请求
	intercepted := &models.InterceptedRequest{
		ID:           interceptID,
		Request:      req,
		Body:         body,
		Timestamp:    time.Now(),
		ResponseChan: make(chan models.InterceptAction, 1),
		Done:         make(chan bool, 1),
	}

	i.stateMu.Lock()
	if !i.interceptEnabled {
		i.stateMu.Unlock()
		return i.processNormalRequest(req, body)
	}
	i.interceptQueue[interceptID] = intercepted
	i.stateMu.Unlock()

	logger.Info("Request intercepted and queued", map[string]interface{}{
		"id":     interceptID,
		"method": req.Method,
		"url":    req.URL.String(),
	})

	// 等待用户处理
	select {
	case action := <-intercepted.ResponseChan:
		switch action.Action {
		case "forward":
			// 继续正常处理请求
			return i.processNormalRequest(req, body)
		case "forward_modified":
			// 使用修改后的请求继续正常处理
			if action.ModifiedRequest != nil || intercepted.ModifiedRequest != nil {
				return i.processModifiedRequest(req, body, intercepted)
			}
			return i.processNormalRequest(req, body)
		case "drop":
			// 丢弃请求
			return fmt.Errorf("request dropped by user")
		case "", interceptActionCancel:
			// 拦截被关闭时自动放行
			return i.processNormalRequest(req, body)
		default:
			logger.Warn("Unknown intercept action", map[string]interface{}{"action": action.Action})
			return i.processNormalRequest(req, body)
		}
	case <-time.After(interceptedWaitTimeout):
		// 超时，自动转发；仅删除本 goroutine 插入的条目
		i.stateMu.Lock()
		if current, ok := i.interceptQueue[interceptID]; ok && current == intercepted {
			delete(i.interceptQueue, interceptID)
		}
		i.stateMu.Unlock()
		return i.processNormalRequest(req, body)
	}
}

func (i *RequestInterceptor) processNormalRequest(req *http.Request, body []byte) error {
	start := time.Now()
	snapshot := i.snapshotState()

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
		"request_id": request.ID,
		"method":     request.Method,
		"url":        request.URL,
		"body_size":  len(body),
	})

	return nil
}

// Enhanced modification methods
func (i *RequestInterceptor) ModifyInterceptedRequest(id string, modified *models.ModifiedRequest) error {
	i.stateMu.Lock()
	intercepted, exists := i.interceptQueue[id]
	if exists {
		intercepted.ModifiedRequest = modified
		intercepted.IsModified = true
		intercepted.ModificationTime = time.Now()
	}
	i.stateMu.Unlock()

	if !exists {
		return fmt.Errorf("intercepted request not found: %s", id)
	}

	logger.Info("Request modified", map[string]interface{}{
		"id":     id,
		"method": modified.Method,
		"url":    modified.URL,
	})

	return nil
}

func (i *RequestInterceptor) ModifyInterceptedResponse(id string, modified *models.ModifiedResponse) error {
	i.stateMu.Lock()
	intercepted, exists := i.interceptQueue[id]
	if exists {
		intercepted.ModifiedResponse = modified
		intercepted.IsModified = true
		intercepted.ModificationTime = time.Now()
	}
	i.stateMu.Unlock()

	if !exists {
		return fmt.Errorf("intercepted request not found: %s", id)
	}

	logger.Info("Response modified", map[string]interface{}{
		"id":          id,
		"status_code": modified.StatusCode,
		"status":      modified.Status,
	})

	return nil
}

func (i *RequestInterceptor) GetInterceptedRequestRaw(id string) (*models.InterceptedRequest, error) {
	i.stateMu.RLock()
	intercepted, exists := i.interceptQueue[id]
	i.stateMu.RUnlock()

	if !exists {
		return nil, fmt.Errorf("intercepted request not found: %s", id)
	}

	return cloneInterceptedRequest(intercepted), nil
}

func (i *RequestInterceptor) HandleModifiedInterceptedRequest(id string, action *models.InterceptAction) error {
	i.stateMu.Lock()
	intercepted, exists := i.interceptQueue[id]
	if !exists {
		i.stateMu.Unlock()
		return fmt.Errorf("intercepted request not found: %s", id)
	}

	switch action.Action {
	case "forward_modified":
		if action.ModifiedRequest != nil {
			intercepted.ModifiedRequest = action.ModifiedRequest
			intercepted.IsModified = true
			intercepted.ModificationTime = time.Now()
		}
	case "modify_response":
		if action.ModifiedResponse != nil {
			intercepted.ModifiedResponse = action.ModifiedResponse
			intercepted.IsModified = true
			intercepted.ModificationTime = time.Now()
		}
	}

	actionCopy := *action
	delete(i.interceptQueue, id)
	i.stateMu.Unlock()

	sendInterceptAction(intercepted, actionCopy)

	logger.Info("Modified intercepted request handled", map[string]interface{}{
		"id":     id,
		"action": action.Action,
	})

	return nil
}

func (i *RequestInterceptor) processModifiedRequest(originalReq *http.Request, originalBody []byte, intercepted *models.InterceptedRequest) error {
	start := time.Now()
	snapshot := i.snapshotState()

	// Get the modified request data
	var modifiedReq *models.ModifiedRequest
	if intercepted.ModifiedRequest != nil {
		modifiedReq = intercepted.ModifiedRequest
	} else {
		// Fallback: create from original request
		headers := make(map[string]string)
		for key, values := range originalReq.Header {
			if len(values) > 0 {
				headers[key] = strings.Join(values, ", ")
			}
		}
		modifiedReq = &models.ModifiedRequest{
			Method:      originalReq.Method,
			URL:         originalReq.URL.String(),
			Headers:     headers,
			Body:        string(originalBody),
			ContentType: originalReq.Header.Get("Content-Type"),
		}
	}

	// Create modified request model for database
	request := &models.Request{
		ProjectID:   snapshot.projectID,
		Method:      modifiedReq.Method,
		URL:         modifiedReq.URL,
		Host:        extractHost(modifiedReq.URL),
		Path:        extractPath(modifiedReq.URL),
		Query:       extractQuery(modifiedReq.URL),
		Headers:     modifiedReq.Headers,
		Body:        []byte(modifiedReq.Body),
		ContentType: modifiedReq.ContentType,
		Timestamp:   start,
	}

	// Store modified request in database
	if err := i.storage.CreateRequest(request); err != nil {
		logger.Error("Failed to store modified request", map[string]interface{}{"error": err.Error()})
		return fmt.Errorf("failed to store modified request: %w", err)
	}

	// 响应侧拿到的是原始请求，匹配键必须使用原始 method/URL
	i.registerRequestMapping(originalReq, start, request.ID)

	// Broadcast new request via IPC (替代WebSocket)
	if snapshot.onRequestCaptured != nil {
		snapshot.onRequestCaptured(request)
	}

	logger.Info("Modified request processed and stored", map[string]interface{}{
		"request_id":   request.ID,
		"original_url": originalReq.URL.String(),
		"modified_url": modifiedReq.URL,
		"modified":     true,
		"body_size":    len(modifiedReq.Body),
	})

	return nil
}

func cloneInterceptedRequest(in *models.InterceptedRequest) *models.InterceptedRequest {
	if in == nil {
		return nil
	}
	clone := *in
	return &clone
}

func sendInterceptAction(intercepted *models.InterceptedRequest, action models.InterceptAction) {
	select {
	case intercepted.ResponseChan <- action:
	default:
		logger.Warn("Intercepted request channel already has a pending action", map[string]interface{}{
			"id":     intercepted.ID,
			"action": action.Action,
		})
	}
}

// Helper function to extract host from URL
func extractHost(rawURL string) string {
	if u, err := url.Parse(rawURL); err == nil {
		return u.Host
	}
	return ""
}

// Helper function to extract path from URL
func extractPath(rawURL string) string {
	if u, err := url.Parse(rawURL); err == nil {
		return u.Path
	}
	return ""
}

// Helper function to extract query from URL
func extractQuery(rawURL string) string {
	if u, err := url.Parse(rawURL); err == nil {
		return u.RawQuery
	}
	return ""
}
