package proxy

import (
	"context"
	"fmt"
	"sync"
	"time"

	"goditing-wails/internal/models"

	"github.com/sirupsen/logrus"
)

// ProxyManager manages proxy server lifecycle and intercept functionality
type ProxyManager struct {
	server      ProxyServer
	interceptor RequestInterceptor
	port        int
	running     bool
	startTime   time.Time
	mutex       sync.RWMutex
}

// NewProxyManager creates a new proxy manager with the given server
func NewProxyManager(server ProxyServer) *ProxyManager {
	return &ProxyManager{
		server:      server,
		interceptor: server.GetInterceptor(),
		running:     false,
	}
}

// Start starts the proxy server on the specified port
func (pm *ProxyManager) Start(port int) error {
	pm.mutex.Lock()
	defer pm.mutex.Unlock()

	if pm.running {
		return fmt.Errorf("proxy is already running on port %d", pm.port)
	}

	// Set the port for the server
	if portSetter, ok := pm.server.(interface{ SetPort(int) }); ok {
		portSetter.SetPort(port)
	}

	// Start the server
	err := pm.server.Start()
	if err != nil {
		return fmt.Errorf("failed to start proxy server: %w", err)
	}

	pm.port = port
	pm.running = true
	pm.startTime = time.Now()

	logrus.WithField("port", port).Info("Proxy manager started")
	return nil
}

// StartWithContext starts the proxy server with a context
func (pm *ProxyManager) StartWithContext(ctx context.Context, port int) error {
	pm.mutex.Lock()
	defer pm.mutex.Unlock()

	if pm.running {
		return fmt.Errorf("proxy is already running on port %d", pm.port)
	}

	// Set the port for the server
	if portSetter, ok := pm.server.(interface{ SetPort(int) }); ok {
		portSetter.SetPort(port)
	}

	// Start the server with context
	err := pm.server.StartWithContext(ctx)
	if err != nil {
		return fmt.Errorf("failed to start proxy server with context: %w", err)
	}

	pm.port = port
	pm.running = true
	pm.startTime = time.Now()

	logrus.WithField("port", port).Info("Proxy manager started with context")
	return nil
}

// Stop stops the proxy server
func (pm *ProxyManager) Stop() error {
	pm.mutex.Lock()
	defer pm.mutex.Unlock()

	if !pm.running {
		return nil
	}

	err := pm.server.Stop()
	if err != nil {
		logrus.WithError(err).Error("Error stopping proxy server")
		return fmt.Errorf("failed to stop proxy server: %w", err)
	}

	pm.running = false
	pm.port = 0

	logrus.Info("Proxy manager stopped")
	return nil
}

// IsRunning returns whether the proxy is currently running
func (pm *ProxyManager) IsRunning() bool {
	pm.mutex.RLock()
	defer pm.mutex.RUnlock()
	return pm.running && pm.server.IsRunning()
}

// GetPort returns the current port the proxy is running on
func (pm *ProxyManager) GetPort() int {
	pm.mutex.RLock()
	defer pm.mutex.RUnlock()
	if pm.running {
		return pm.port
	}
	return 0
}

// GetUptime returns how long the proxy has been running
func (pm *ProxyManager) GetUptime() time.Duration {
	pm.mutex.RLock()
	defer pm.mutex.RUnlock()
	if pm.running {
		return time.Since(pm.startTime)
	}
	return 0
}

// GetStartTime returns when the proxy was started
func (pm *ProxyManager) GetStartTime() time.Time {
	pm.mutex.RLock()
	defer pm.mutex.RUnlock()
	return pm.startTime
}

// EnableIntercept enables or disables request interception
func (pm *ProxyManager) EnableIntercept(enabled bool) error {
	if pm.interceptor == nil {
		return fmt.Errorf("interceptor not available")
	}

	if enabled {
		pm.interceptor.EnableIntercept()
		logrus.Info("Request interception enabled")
	} else {
		pm.interceptor.DisableIntercept()
		logrus.Info("Request interception disabled")
	}

	return nil
}

// IsInterceptEnabled returns whether request interception is enabled
func (pm *ProxyManager) IsInterceptEnabled() bool {
	if pm.interceptor == nil {
		return false
	}
	return pm.interceptor.IsInterceptEnabled()
}

// ForwardInterceptedRequest forwards an intercepted request
func (pm *ProxyManager) ForwardInterceptedRequest(requestID string) error {
	if pm.interceptor == nil {
		return fmt.Errorf("interceptor not available")
	}

	err := pm.interceptor.HandleInterceptedRequest(requestID, "forward")
	if err != nil {
		return fmt.Errorf("failed to forward intercepted request: %w", err)
	}

	logrus.WithField("requestId", requestID).Info("Intercepted request forwarded")
	return nil
}

// DropInterceptedRequest drops an intercepted request
func (pm *ProxyManager) DropInterceptedRequest(requestID string) error {
	if pm.interceptor == nil {
		return fmt.Errorf("interceptor not available")
	}

	err := pm.interceptor.HandleInterceptedRequest(requestID, "drop")
	if err != nil {
		return fmt.Errorf("failed to drop intercepted request: %w", err)
	}

	logrus.WithField("requestId", requestID).Info("Intercepted request dropped")
	return nil
}

// ModifyInterceptedRequest modifies an intercepted request
func (pm *ProxyManager) ModifyInterceptedRequest(requestID string, modifications interface{}) error {
	if pm.interceptor == nil {
		return fmt.Errorf("interceptor not available")
	}

	// Convert modifications to proper type
	if modifiedReq, ok := modifications.(*models.ModifiedRequest); ok {
		err := pm.interceptor.ModifyInterceptedRequest(requestID, modifiedReq)
		if err != nil {
			return fmt.Errorf("failed to modify intercepted request: %w", err)
		}
	} else {
		return fmt.Errorf("invalid modification type")
	}

	logrus.WithField("requestId", requestID).Info("Intercepted request modified")
	return nil
}

// GetInterceptedRequests returns all currently intercepted requests
func (pm *ProxyManager) GetInterceptedRequests() ([]*models.InterceptedRequest, error) {
	if pm.interceptor == nil {
		return nil, fmt.Errorf("interceptor not available")
	}

	return pm.interceptor.GetInterceptQueue(), nil
}

// GetInterceptor returns the request interceptor
func (pm *ProxyManager) GetInterceptor() RequestInterceptor {
	return pm.interceptor
}

// GetServer returns the underlying proxy server
func (pm *ProxyManager) GetServer() ProxyServer {
	return pm.server
}

// GetStatus returns the current status of the proxy manager
func (pm *ProxyManager) GetStatus() map[string]interface{} {
	pm.mutex.RLock()
	defer pm.mutex.RUnlock()

	status := map[string]interface{}{
		"running":   pm.running,
		"port":      pm.port,
		"startTime": pm.startTime,
		"uptime":    0,
	}

	if pm.running {
		status["uptime"] = time.Since(pm.startTime).Seconds()
	}

	if pm.interceptor != nil {
		status["interceptEnabled"] = pm.interceptor.IsInterceptEnabled()
		status["interceptQueueSize"] = len(pm.interceptor.GetInterceptQueue())
	}

	return status
}