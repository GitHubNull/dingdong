package proxy

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"time"

	"goditing-wails/internal/utils/logger"

	"github.com/homuler/mitm-go"
	mitmhttp "github.com/homuler/mitm-go/http"
)

// MitmProxy implements a robust HTTP/HTTPS proxy using mitm-go library

// certDownloadHost 是 Burp 风格的证书下载魔法域名（浏览器走代理访问 http://goditing/）
const certDownloadHost = "goditing"

type MitmProxy struct {
	port        int
	server      *http.Server
	proxyServer mitmhttp.ProxyServer
	interceptor RequestInterceptor
	certManager CertManager
	isRunning   bool
}

// MitmProxy uses the same interfaces as HTTPProxy for compatibility

// NewMitmProxy creates a new MITM proxy instance
func NewMitmProxy(config Config) *MitmProxy {
	return &MitmProxy{
		port:        config.Port,
		certManager: config.CertManager,
		interceptor: config.Interceptor,
		isRunning:   false,
	}
}

// NewHTTPProxyMitm creates a new HTTP proxy using MITM library (drop-in replacement)
func NewHTTPProxyMitm(config Config) *MitmProxy {
	return NewMitmProxy(config)
}

// StartWithContext starts the MITM proxy server with context (for interface compatibility)
func (p *MitmProxy) StartWithContext(ctx context.Context) error {
	return p.Start()
}

// Start starts the MITM proxy server
func (p *MitmProxy) Start() error {
	if p.isRunning {
		return fmt.Errorf("proxy is already running")
	}

	// Get the root certificate for TLS configuration
	rootCert, err := p.certManager.GetRootCA()
	if err != nil {
		return fmt.Errorf("failed to get root certificate: %w", err)
	}

	// Create TLS configuration for mitm-go
	tlsConfig := &mitm.TLSConfig{
		RootCertificate: rootCert,
		GetServerConfig: mitm.DefaultGetTLSServerConfig,
		GetClientConfig: mitm.DefaultGetTLSClientConfig,
		GetDestination: func(conn net.Conn, serverName string) net.Addr {
			// For HTTP proxy, destination is determined by the request
			// This will be overridden by the request handler
			return nil
		},
		NextProtos: []string{"h2", "http/1.1"},
	}

	// Create custom handler that integrates with our interceptor
	handler := p.createInterceptorHandler()

	// Create the proxy server with custom handler
	p.proxyServer = mitmhttp.NewProxyServer(
		tlsConfig,
		mitmhttp.Handler(handler),
		mitmhttp.Addr(fmt.Sprintf(":%d", p.port)),
		mitmhttp.ReadTimeout(30*time.Second),
		mitmhttp.WriteTimeout(30*time.Second),
		mitmhttp.IdleTimeout(60*time.Second),
	)

	// Start the proxy server
	logger.Info("Starting MITM proxy server", map[string]interface{}{
		"port": p.port,
		"type": "mitm-proxy",
	})
	
	go func() {
		if err := p.proxyServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Error("MITM proxy server error", map[string]interface{}{
				"port":  p.port,
				"error": err.Error(),
			})
		}
	}()

	p.isRunning = true
	logger.Info("MITM proxy server started successfully", map[string]interface{}{
		"port": p.port,
	})
	return nil
}

// Stop stops the MITM proxy server
func (p *MitmProxy) Stop() error {
	if !p.isRunning {
		return nil
	}

	logger.Info("Stopping MITM proxy server", map[string]interface{}{
		"port": p.port,
	})
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := p.proxyServer.Shutdown(ctx); err != nil {
		logger.Error("Error shutting down MITM proxy", map[string]interface{}{
			"port":  p.port,
			"error": err.Error(),
		})
		return err
	}

	p.isRunning = false
	logger.Info("MITM proxy stopped successfully", map[string]interface{}{
		"port": p.port,
	})
	return nil
}

// IsRunning returns whether the proxy is currently running
func (p *MitmProxy) IsRunning() bool {
	return p.isRunning
}

// GetPort returns the port the proxy is configured to run on
func (p *MitmProxy) GetPort() int {
	return p.port
}

func (p *MitmProxy) GetInterceptor() RequestInterceptor {
	return p.interceptor
}

// serveCertDownload 拦截 Burp 风格的证书下载请求（魔法域名或代理自身地址），已响应则返回 true
func (p *MitmProxy) serveCertDownload(w http.ResponseWriter, r *http.Request) bool {
	// 注意取带端口的 Host：Hostname() 会剥掉端口，导致自身地址判断失效
	host := r.URL.Host
	if host == "" {
		host = r.Host
	}
	hostOnly, port := host, ""
	if h, pt, err := net.SplitHostPort(host); err == nil {
		hostOnly, port = h, pt
	}

	// 魔法域名：浏览器走代理访问 http://goditing/（兼容 origin-form）
	if strings.EqualFold(hostOnly, certDownloadHost) {
		p.writeCACert(w)
		return true
	}

	// 浏览器直连代理自身地址（如手动访问 http://127.0.0.1:8888/）：
	// 仅当端口与代理监听端口一致才拦截，避免误伤经代理访问其他 loopback 端口的流量
	if port == fmt.Sprintf("%d", p.port) && isLoopbackHost(hostOnly) {
		if r.URL.Path == "/cert" || r.URL.Path == "/ca.crt" {
			p.writeCACert(w)
		} else {
			p.writeCertLandingPage(w)
		}
		return true
	}
	return false
}

func isLoopbackHost(host string) bool {
	switch strings.ToLower(host) {
	case "127.0.0.1", "localhost", "::1":
		return true
	}
	return false
}

// writeCACert 返回根 CA PEM 附件
func (p *MitmProxy) writeCACert(w http.ResponseWriter) {
	pemBytes, err := p.certManager.GetRootCAPEM()
	if err != nil {
		logger.Error("Failed to serve CA certificate", map[string]interface{}{"error": err.Error()})
		http.Error(w, "Failed to load CA certificate", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/x-x509-ca-cert")
	w.Header().Set("Content-Disposition", `attachment; filename="goditing-ca.crt"`)
	w.Write(pemBytes)
}

// writeCertLandingPage 直连代理地址时返回证书下载落地页
func (p *MitmProxy) writeCertLandingPage(w http.ResponseWriter) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	fmt.Fprintf(w, `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>叮咚 CA 证书下载</title>
<style>body{font-family:sans-serif;max-width:640px;margin:48px auto;padding:0 16px;color:#333}
a.btn{display:inline-block;padding:10px 24px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px}
code{background:#f3f4f6;padding:2px 6px;border-radius:4px}</style></head>
<body>
<h2>叮咚代理运行中</h2>
<p>点击下方按钮下载 CA 根证书并安装到系统信任存储：</p>
<p><a class="btn" href="/cert">下载 CA 证书（goditing-ca.crt）</a></p>
<p>下载后请与应用「设置 → 证书管理」页显示的 SHA-256 指纹核对，确认无误后再安装。</p>
<p>浏览器代理配置：<code>127.0.0.1:%d</code>（HTTP/HTTPS）。安装并信任 CA 后，HTTPS 报文即可正常解密抓包。</p>
<p><b>Linux 注意：</b>双击 .crt 只会打开证书查看器，其「导入」不会写入系统信任存储。请使用应用「设置 → 证书管理」页的「安装到系统信任存储」一键安装（会弹出系统授权框）。</p>
<p>注意：Firefox 不走系统证书库，需在浏览器证书管理器中手动导入本证书。</p>
</body>
</html>`, p.port)
}

// createInterceptorHandler creates a custom HTTP handler that integrates with our interceptor
func (p *MitmProxy) createInterceptorHandler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Burp 风格的 CA 证书下载（魔法域名或代理自身地址）
		if p.serveCertDownload(w, r) {
			return
		}

		// Read the request body
		var requestBody []byte
		if r.Body != nil {
			var err error
			requestBody, err = io.ReadAll(r.Body)
			if err != nil {
				http.Error(w, "Failed to read request body", http.StatusInternalServerError)
				return
			}
			r.Body.Close()
			// Restore body for upstream request
			r.Body = io.NopCloser(bytes.NewReader(requestBody))
		}

		// Call interceptor before sending request
		if p.interceptor != nil {
			logger.Debug("Intercepting request", map[string]interface{}{
				"method":      r.Method,
				"url":         r.URL.String(),
				"body_size":   len(requestBody),
				"user_agent":  r.Header.Get("User-Agent"),
				"remote_addr": r.RemoteAddr,
			})
			
			err := p.interceptor.InterceptRequest(r, requestBody)
			if err != nil {
				logger.Error("Interceptor InterceptRequest error", map[string]interface{}{
					"method": r.Method,
					"url":    r.URL.String(),
					"error":  err.Error(),
				})
				
				// Check if this is a "request dropped" error
				if strings.Contains(err.Error(), "request dropped by user") {
					// Send 204 No Content response for dropped requests
					w.WriteHeader(http.StatusNoContent)
					logger.Info("Request dropped by user interception", map[string]interface{}{
						"method": r.Method,
						"url":    r.URL.String(),
					})
					return
				}
				
				http.Error(w, "Interceptor error", http.StatusInternalServerError)
				return
			}
		}

		// Create HTTP client for upstream request
		client := &http.Client{
			Timeout: 30 * time.Second,
			Transport: &http.Transport{
				DisableKeepAlives: false,
				MaxIdleConns:      100,
				IdleConnTimeout:   90 * time.Second,
			},
		}

		// Create upstream request
		upstreamReq, err := http.NewRequestWithContext(r.Context(), r.Method, r.URL.String(), bytes.NewReader(requestBody))
		if err != nil {
			logger.Error("Failed to create upstream request", map[string]interface{}{
			"error": err.Error(),
		})
			http.Error(w, "Failed to create upstream request", http.StatusInternalServerError)
			return
		}

		// Copy headers from original request
		for name, values := range r.Header {
			for _, value := range values {
				upstreamReq.Header.Add(name, value)
			}
		}

		// Send request to upstream server
		start := time.Now()
		resp, err := client.Do(upstreamReq)
		duration := time.Since(start)
		
		if err != nil {
			logger.Error("Failed to send upstream request", map[string]interface{}{
				"method":   r.Method,
				"url":      r.URL.String(),
				"duration": duration.String(),
				"error":    err.Error(),
			})
			http.Error(w, "Failed to send upstream request", http.StatusBadGateway)
			return
		}
		defer resp.Body.Close()

		// Read response body
		responseBody, err := io.ReadAll(resp.Body)
		if err != nil {
			logger.Error("Failed to read response body", map[string]interface{}{
			"error": err.Error(),
		})
			http.Error(w, "Failed to read response body", http.StatusInternalServerError)
			return
		}

		// Call interceptor after receiving response
		if p.interceptor != nil {
			logger.Debug("Intercepting response", map[string]interface{}{
				"method":         r.Method,
				"url":            r.URL.String(),
				"status_code":    resp.StatusCode,
				"response_size":  len(responseBody),
				"duration":       duration.String(),
				"content_type":   resp.Header.Get("Content-Type"),
			})
			
			err := p.interceptor.InterceptResponse(r, resp, responseBody)
			if err != nil {
				logger.Error("Interceptor InterceptResponse error", map[string]interface{}{
					"method":      r.Method,
					"url":         r.URL.String(),
					"status_code": resp.StatusCode,
					"error":       err.Error(),
				})
				// Continue with original response
			}
		}

		// Write response to client
		// Copy response headers
		for name, values := range resp.Header {
			for _, value := range values {
				w.Header().Add(name, value)
			}
		}

		// Set status code
		w.WriteHeader(resp.StatusCode)

		// Write response body
		w.Write(responseBody)

		logger.Info("Successfully proxied request", map[string]interface{}{
			"method":         r.Method,
			"url":            r.URL.String(),
			"status_code":    resp.StatusCode,
			"request_size":   len(requestBody),
			"response_size":  len(responseBody),
			"duration":       duration.String(),
			"user_agent":     r.Header.Get("User-Agent"),
			"content_type":   resp.Header.Get("Content-Type"),
		})
	})
}