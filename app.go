package main

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"goditing-wails/internal/cert"
	"goditing-wails/internal/interceptor"
	"goditing-wails/internal/models"
	"goditing-wails/internal/proxy"
	"goditing-wails/internal/replay"
	"goditing-wails/internal/storage"
	"goditing-wails/internal/utils/httpdecode"
	"goditing-wails/internal/utils/logger"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// App struct - Wails 应用主结构
type App struct {
	ctx           context.Context
	proxyManager  *proxy.ProxyManager
	storage       *storage.SQLiteStorage
	certManager   *cert.SimpleCertManager
	interceptor   *interceptor.RequestInterceptor
	replayService *replay.ReplayService
}

// NewApp creates a new App application struct
func NewApp() *App {
	return &App{}
}

// startup is called when the app starts
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx

	// Setup logging
	a.setupLogging()

	// Initialize storage
	dbPath := filepath.Join(".", "data", "goditing.db")
	os.MkdirAll(filepath.Dir(dbPath), 0755)

	storage, err := storage.NewSQLiteStorage(storage.Config{DBPath: dbPath})
	if err != nil {
		logger.Fatal("Failed to initialize storage", map[string]interface{}{"error": err.Error()})
		return
	}
	a.storage = storage

	if err := storage.EnsureDefaultProject(); err != nil {
		logger.Error("Failed to ensure default project", map[string]interface{}{"error": err.Error()})
	}

	// Initialize certificate manager
	certPath := filepath.Join(".", "certs")
	certManager, err := cert.NewSimpleCertManager(cert.Config{RootCAPath: certPath})
	if err != nil {
		logger.Fatal("Failed to initialize certificate manager", map[string]interface{}{"error": err.Error()})
		return
	}
	a.certManager = certManager

	// Initialize request interceptor
	a.interceptor = interceptor.NewRequestInterceptor(storage, 1, 1)

	// Initialize proxy
	httpProxy := proxy.NewMitmProxy(proxy.Config{
		Port:        8888,
		CertManager: certManager,
		Interceptor: a.interceptor,
	})
	a.proxyManager = proxy.NewProxyManager(httpProxy)

	// Initialize replay service
	a.replayService = replay.NewReplayService(storage)

	// Setup event handlers for proxy events
	a.setupProxyEventHandlers()

	logger.Info("Goditing Wails app started successfully")
}

// shutdown is called when the app is shutting down
func (a *App) shutdown(ctx context.Context) {
	logger.Info("Shutting down Goditing Wails app...")

	if a.proxyManager != nil && a.proxyManager.IsRunning() {
		a.proxyManager.Stop()
	}

	if a.storage != nil {
		a.storage.Close()
	}

	logger.Info("Goditing Wails app shutdown complete")
}

// setupLogging initializes the logging system
func (a *App) setupLogging() {
	logsDir := filepath.Join(".", "logs")
	os.MkdirAll(logsDir, 0755)

	timestamp := time.Now().Format("2006-01-02_15-04-05")
	config := logger.Config{
		Level:       logger.InfoLevel,
		EnableFile:  true,
		EnableColor: false,
		FilePath:    filepath.Join(logsDir, fmt.Sprintf("goditing_%s.log", timestamp)),
	}

	logger.InitGlobalLogger(config)
	logger.Info("Logging system initialized", map[string]interface{}{"log_file": config.FilePath})
}

// setupProxyEventHandlers sets up event handlers for proxy events
func (a *App) setupProxyEventHandlers() {
	if a.interceptor == nil {
		return
	}

	// Configure request captured callback
	onRequestCaptured := func(request *models.Request) {
		logger.Debug("Emitting request captured event", map[string]interface{}{
			"request_id": request.ID,
			"method":     request.Method,
			"url":        request.URL,
		})
		runtime.EventsEmit(a.ctx, "request:captured", request)
	}

	// Configure response captured callback
	onResponseCaptured := func(response *models.Response) {
		logger.Debug("Emitting response captured event", map[string]interface{}{
			"request_id":  response.RequestID,
			"status_code": response.StatusCode,
		})
		runtime.EventsEmit(a.ctx, "response:captured", response)
	}

	// Set the callbacks in the interceptor
	a.interceptor.SetIPCCallbacks(onRequestCaptured, onResponseCaptured)

	logger.Info("Proxy event handlers configured for Wails events")
}

// ==================== Proxy Control Methods ====================

// StartProxy starts the proxy server
func (a *App) StartProxy(port int) (map[string]interface{}, error) {
	if a.proxyManager == nil {
		return nil, fmt.Errorf("proxy manager not initialized")
	}

	if port == 0 {
		port = 8888
	}

	err := a.proxyManager.Start(port)
	if err != nil {
		logger.Error("Failed to start proxy", map[string]interface{}{"error": err.Error()})
		return nil, err
	}

	// Emit status change event
	runtime.EventsEmit(a.ctx, "proxy:statusChanged", map[string]interface{}{
		"running": true,
		"port":    port,
	})

	logger.Info("Proxy started", map[string]interface{}{"port": port})
	return map[string]interface{}{
		"success": true,
		"port":    port,
		"message": "Proxy started successfully",
	}, nil
}

// StopProxy stops the proxy server
func (a *App) StopProxy() (map[string]interface{}, error) {
	if a.proxyManager == nil {
		return nil, fmt.Errorf("proxy manager not initialized")
	}

	err := a.proxyManager.Stop()
	if err != nil {
		logger.Error("Failed to stop proxy", map[string]interface{}{"error": err.Error()})
		return nil, err
	}

	// Emit status change event
	runtime.EventsEmit(a.ctx, "proxy:statusChanged", map[string]interface{}{
		"running": false,
		"port":    0,
	})

	logger.Info("Proxy stopped")
	return map[string]interface{}{
		"success": true,
		"message": "Proxy stopped successfully",
	}, nil
}

// GetProxyStatus returns the current proxy status
func (a *App) GetProxyStatus() (map[string]interface{}, error) {
	status := map[string]interface{}{
		"running":   false,
		"port":      0,
		"startTime": nil,
	}

	if a.proxyManager != nil && a.proxyManager.IsRunning() {
		status["running"] = true
		status["port"] = a.proxyManager.GetPort()
	}

	return status, nil
}

// RestartProxy restarts the proxy server
func (a *App) RestartProxy(port int) (map[string]interface{}, error) {
	if a.proxyManager == nil {
		return nil, fmt.Errorf("proxy manager not initialized")
	}

	if a.proxyManager.IsRunning() {
		a.proxyManager.Stop()
		time.Sleep(100 * time.Millisecond)
	}

	return a.StartProxy(port)
}

// ==================== Request Management Methods ====================

// GetRequests returns a list of requests
func (a *App) GetRequests(limit int, offset int) ([]*models.Request, error) {
	if a.storage == nil {
		return []*models.Request{}, nil
	}

	if limit == 0 {
		limit = 100
	}

	requests, err := a.storage.GetRequestsByProject(1, limit, offset)
	if err != nil {
		logger.Error("Failed to get requests", map[string]interface{}{"error": err.Error()})
		return nil, err
	}

	return requests, nil
}

// GetRequest returns a single request with its response
func (a *App) GetRequest(id int64) (*models.RequestWithResponse, error) {
	if a.storage == nil {
		return nil, nil
	}

	item, err := a.storage.GetRequestWithResponse(id)
	if err != nil {
		logger.Error("Failed to get request", map[string]interface{}{
			"error":      err.Error(),
			"request_id": id,
		})
		return nil, err
	}

	// 响应体按 Content-Encoding 解压后返回（数据库保留原始字节）；
	// 解压失败时回退原始数据，不影响详情展示
	if item != nil && item.Response != nil && len(item.Response.Body) > 0 {
		encoding := headerValue(item.Response.Headers, "content-encoding")
		decoded, decodeErr := httpdecode.Decode(item.Response.Body, encoding)
		if decodeErr != nil {
			logger.Warn("Failed to decode response body", map[string]interface{}{
				"error":            decodeErr.Error(),
				"request_id":       id,
				"content_encoding": encoding,
			})
		} else {
			item.Response.Body = decoded
		}
	}

	return item, nil
}

// headerValue 大小写不敏感地读取响应头
func headerValue(headers map[string]string, name string) string {
	for key, value := range headers {
		if strings.EqualFold(key, name) {
			return value
		}
	}
	return ""
}

// DeleteRequest deletes a request by ID
func (a *App) DeleteRequest(id int64) error {
	if a.storage == nil {
		return fmt.Errorf("storage not initialized")
	}

	err := a.storage.DeleteRequest(id)
	if err != nil {
		logger.Error("Failed to delete request", map[string]interface{}{
			"error":      err.Error(),
			"request_id": id,
		})
		return err
	}

	logger.Info("Request deleted", map[string]interface{}{"request_id": id})
	return nil
}

// ClearRequests clears all requests
func (a *App) ClearRequests() (map[string]interface{}, error) {
	if a.storage == nil {
		return nil, fmt.Errorf("storage not initialized")
	}

	err := a.storage.ClearRequests()
	if err != nil {
		logger.Error("Failed to clear requests", map[string]interface{}{"error": err.Error()})
		return nil, err
	}

	logger.Info("All requests cleared")
	return map[string]interface{}{
		"success": true,
		"message": "All requests cleared successfully",
	}, nil
}

// GetRequestCount returns the total number of requests
func (a *App) GetRequestCount() (int64, error) {
	if a.storage == nil {
		return 0, nil
	}

	count, err := a.storage.GetRequestCount()
	if err != nil {
		logger.Error("Failed to get request count", map[string]interface{}{"error": err.Error()})
		return 0, err
	}

	return count, nil
}

// ==================== Intercept Control Methods ====================

// EnableIntercept enables request interception
func (a *App) EnableIntercept() (map[string]interface{}, error) {
	if a.proxyManager == nil {
		return nil, fmt.Errorf("proxy manager not initialized")
	}

	err := a.proxyManager.EnableIntercept(true)
	if err != nil {
		logger.Error("Failed to enable intercept", map[string]interface{}{"error": err.Error()})
		return nil, err
	}

	runtime.EventsEmit(a.ctx, "intercept:statusChanged", map[string]interface{}{
		"enabled": true,
	})

	logger.Info("Intercept enabled")
	return map[string]interface{}{
		"success": true,
		"enabled": true,
		"message": "Intercept enabled successfully",
	}, nil
}

// DisableIntercept disables request interception
func (a *App) DisableIntercept() (map[string]interface{}, error) {
	if a.proxyManager == nil {
		return nil, fmt.Errorf("proxy manager not initialized")
	}

	err := a.proxyManager.EnableIntercept(false)
	if err != nil {
		logger.Error("Failed to disable intercept", map[string]interface{}{"error": err.Error()})
		return nil, err
	}

	runtime.EventsEmit(a.ctx, "intercept:statusChanged", map[string]interface{}{
		"enabled": false,
	})

	logger.Info("Intercept disabled")
	return map[string]interface{}{
		"success": true,
		"enabled": false,
		"message": "Intercept disabled successfully",
	}, nil
}

// GetInterceptStatus returns the current intercept status
func (a *App) GetInterceptStatus() (map[string]interface{}, error) {
	// Get status from proxy manager
	enabled := false
	if a.proxyManager != nil {
		enabled = a.proxyManager.IsInterceptEnabled()
	}

	return map[string]interface{}{
		"enabled": enabled,
	}, nil
}

// ForwardInterceptedRequest forwards an intercepted request
func (a *App) ForwardInterceptedRequest(requestID string) (map[string]interface{}, error) {
	if a.proxyManager == nil {
		return nil, fmt.Errorf("proxy manager not initialized")
	}

	err := a.proxyManager.ForwardInterceptedRequest(requestID)
	if err != nil {
		logger.Error("Failed to forward intercepted request", map[string]interface{}{
			"error":      err.Error(),
			"request_id": requestID,
		})
		return nil, err
	}

	logger.Info("Intercepted request forwarded", map[string]interface{}{"request_id": requestID})
	return map[string]interface{}{
		"success":   true,
		"requestId": requestID,
		"action":    "forwarded",
	}, nil
}

// DropInterceptedRequest drops an intercepted request
func (a *App) DropInterceptedRequest(requestID string) (map[string]interface{}, error) {
	if a.proxyManager == nil {
		return nil, fmt.Errorf("proxy manager not initialized")
	}

	err := a.proxyManager.DropInterceptedRequest(requestID)
	if err != nil {
		logger.Error("Failed to drop intercepted request", map[string]interface{}{
			"error":      err.Error(),
			"request_id": requestID,
		})
		return nil, err
	}

	logger.Info("Intercepted request dropped", map[string]interface{}{"request_id": requestID})
	return map[string]interface{}{
		"success":   true,
		"requestId": requestID,
		"action":    "dropped",
	}, nil
}

// ModifyInterceptedRequest modifies an intercepted request
func (a *App) ModifyInterceptedRequest(requestID string, modifications map[string]interface{}) (map[string]interface{}, error) {
	if a.proxyManager == nil {
		return nil, fmt.Errorf("proxy manager not initialized")
	}

	err := a.proxyManager.ModifyInterceptedRequest(requestID, modifications)
	if err != nil {
		logger.Error("Failed to modify intercepted request", map[string]interface{}{
			"error":      err.Error(),
			"request_id": requestID,
		})
		return nil, err
	}

	logger.Info("Intercepted request modified", map[string]interface{}{"request_id": requestID})
	return map[string]interface{}{
		"success":   true,
		"requestId": requestID,
		"action":    "modified",
	}, nil
}

// GetInterceptQueue returns the current intercept queue
func (a *App) GetInterceptQueue() ([]*models.InterceptedRequest, error) {
	if a.interceptor == nil {
		return []*models.InterceptedRequest{}, nil
	}

	queue := a.interceptor.GetInterceptQueue()
	return queue, nil
}

// ==================== Replay Methods ====================

// ReplayRequest replays a single request
func (a *App) ReplayRequest(requestData map[string]interface{}) (map[string]interface{}, error) {
	if a.replayService == nil {
		return nil, fmt.Errorf("replay service not initialized")
	}

	// Parse request data
	replayReq := &replay.ReplayRequest{}

	if method, ok := requestData["method"].(string); ok {
		replayReq.Method = method
	}
	if url, ok := requestData["url"].(string); ok {
		replayReq.URL = url
	}
	if headers, ok := requestData["headers"].(map[string]interface{}); ok {
		replayReq.Headers = make(map[string]string)
		for k, v := range headers {
			if str, ok := v.(string); ok {
				replayReq.Headers[k] = str
			}
		}
	}
	if body, ok := requestData["body"].(string); ok {
		replayReq.Body = []byte(body)
	}

	// Execute replay
	record, err := a.replayService.ReplaySingleRequest(a.ctx, 1, replayReq)
	if err != nil {
		logger.Error("Failed to replay request", map[string]interface{}{"error": err.Error()})
		return nil, err
	}

	logger.Info("Request replayed", map[string]interface{}{"record_id": record.ID})
	return map[string]interface{}{
		"success": true,
		"record":  record,
	}, nil
}

// GetReplayHistory returns replay history
func (a *App) GetReplayHistory(limit int, offset int) ([]*models.ReplayRecord, error) {
	if a.replayService == nil {
		return []*models.ReplayRecord{}, nil
	}

	if limit == 0 {
		limit = 100
	}

	records, err := a.replayService.GetReplayHistory(1, limit, offset)
	if err != nil {
		logger.Error("Failed to get replay history", map[string]interface{}{"error": err.Error()})
		return nil, err
	}

	return records, nil
}

// ==================== File Operations ====================

// OpenFileDialog opens a file dialog for selecting files
func (a *App) OpenFileDialog() (string, error) {
	selection, err := runtime.OpenFileDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "选择文件",
		Filters: []runtime.FileFilter{
			{DisplayName: "JSON 文件", Pattern: "*.json"},
			{DisplayName: "所有文件", Pattern: "*"},
		},
	})
	if err != nil {
		return "", err
	}
	return selection, nil
}

// SaveFileDialog opens a file dialog for saving files
func (a *App) SaveFileDialog(defaultFilename string) (string, error) {
	selection, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:            "保存文件",
		DefaultFilename:  defaultFilename,
		DefaultDirectory: ".",
		Filters: []runtime.FileFilter{
			{DisplayName: "JSON 文件", Pattern: "*.json"},
			{DisplayName: "文本文件", Pattern: "*.txt"},
		},
	})
	if err != nil {
		return "", err
	}
	return selection, nil
}

// ==================== System Information ====================

// GetSystemInfo returns system information
func (a *App) GetSystemInfo() (map[string]interface{}, error) {
	return map[string]interface{}{
		"platform":   runtime.Environment(a.ctx).Platform,
		"buildType":  runtime.Environment(a.ctx).BuildType,
		"appVersion": "1.0.0",
	}, nil
}

// GetAppVersion returns the application version
func (a *App) GetAppVersion() string {
	return "1.0.0"
}

// ==================== Statistics ====================

// GetStatistics returns proxy statistics
func (a *App) GetStatistics() (map[string]interface{}, error) {
	stats := map[string]interface{}{
		"totalRequests": 0,
		"proxyRunning":  false,
		"proxyPort":     0,
	}

	if a.storage != nil {
		count, err := a.storage.GetRequestCount()
		if err != nil {
			return nil, err
		}
		stats["totalRequests"] = count
	}

	if a.proxyManager != nil {
		stats["proxyRunning"] = a.proxyManager.IsRunning()
		stats["proxyPort"] = a.proxyManager.GetPort()
	}

	return stats, nil
}

// ==================== Debug ====================

// OpenDevTools opens the Chrome DevTools for debugging
// Note: On Windows, press F12 or Ctrl+Shift+I when the app window is focused to open DevTools
// Or use the Debug menu option in the application
func (a *App) OpenDevTools() string {
	// Log instructions for opening DevTools
	msg := "DevTools 打开方式:\n1. 在应用窗口中按 F12\n2. 按 Ctrl+Shift+I\n3. 右键点击页面选择'检查'"
	logger.Info(msg)
	return msg
}
