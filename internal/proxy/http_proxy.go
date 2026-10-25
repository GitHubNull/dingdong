package proxy

import (
	"bufio"
	"bytes"
	"context"
	"crypto/tls"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"goditing-wails/internal/models"

	"github.com/sirupsen/logrus"
)

type HTTPProxy struct {
	listener    net.Listener
	certManager CertManager
	interceptor RequestInterceptor
	mu          sync.RWMutex
	running     bool
	port        int
}

type CertManager interface {
	GetCertificate(host string) (tls.Certificate, error)
	GetRootCA() (*tls.Certificate, error)
	GetRootCAPEM() ([]byte, error)
}

// Import intercept types from models
// All intercept-related types are now defined in models/intercept_types.go

// Methods moved to models/intercept_types.go to avoid non-local type issues

type RequestInterceptor interface {
	InterceptRequest(req *http.Request, body []byte) error
	InterceptRequestWithResult(req *http.Request, body []byte) *models.InterceptResult
	InterceptResponse(req *http.Request, resp *http.Response, body []byte) error
	EnableIntercept()
	DisableIntercept()
	IsInterceptEnabled() bool
	GetInterceptQueue() []*models.InterceptedRequest
	HandleInterceptedRequest(id string, action string) error
	
	// Enhanced modification methods
	ModifyInterceptedRequest(id string, modified *models.ModifiedRequest) error
	ModifyInterceptedResponse(id string, modified *models.ModifiedResponse) error
	GetInterceptedRequestRaw(id string) (*models.InterceptedRequest, error)
	HandleModifiedInterceptedRequest(id string, action *models.InterceptAction) error
	
	// Rule management methods
	GetInterceptRules() []models.InterceptRule
	AddInterceptRule(rule models.InterceptRule) error
	UpdateInterceptRule(ruleID string, updatedRule models.InterceptRule) error
	DeleteInterceptRule(ruleID string) error
	SetInterceptRules(rules []models.InterceptRule)
}

type Config struct {
	Port        int
	CertManager CertManager
	Interceptor RequestInterceptor
}

func NewHTTPProxy(config Config) *HTTPProxy {
	return &HTTPProxy{
		port:        config.Port,
		certManager: config.CertManager,
		interceptor: config.Interceptor,
	}
}

func (p *HTTPProxy) startInternal(ctx context.Context) error {
	p.mu.Lock()
	defer p.mu.Unlock()

	if p.running {
		return fmt.Errorf("proxy is already running")
	}

	listener, err := net.Listen("tcp", fmt.Sprintf(":%d", p.port))
	if err != nil {
		return fmt.Errorf("failed to listen on port %d: %w", p.port, err)
	}

	p.listener = listener
	p.running = true

	logrus.WithField("port", p.port).Info("HTTP/HTTPS proxy server started")

	go p.serve(ctx)

	return nil
}

func (p *HTTPProxy) Stop() error {
	p.mu.Lock()
	defer p.mu.Unlock()

	if !p.running {
		return nil
	}

	p.running = false

	if p.listener != nil {
		return p.listener.Close()
	}

	return nil
}

func (p *HTTPProxy) IsRunning() bool {
	p.mu.RLock()
	defer p.mu.RUnlock()
	return p.running
}

// StartWithContext starts the proxy server with context
func (p *HTTPProxy) StartWithContext(ctx context.Context) error {
	return p.startInternal(ctx)
}

// Start starts the proxy server (wrapper for interface compatibility)
func (p *HTTPProxy) Start() error {
	return p.startInternal(context.Background())
}

// GetPort returns the port the proxy is configured to run on
func (p *HTTPProxy) GetPort() int {
	return p.port
}

func (p *HTTPProxy) serve(ctx context.Context) {
	for {
		select {
		case <-ctx.Done():
			return
		default:
			conn, err := p.listener.Accept()
			if err != nil {
				if p.IsRunning() {
					logrus.WithError(err).Error("Failed to accept connection")
				}
				continue
			}

			go p.handleConnection(conn)
		}
	}
}

func (p *HTTPProxy) handleConnection(conn net.Conn) {
	defer conn.Close()

	reader := bufio.NewReader(conn)
	req, err := http.ReadRequest(reader)
	if err != nil {
		logrus.WithError(err).Error("Failed to read request")
		return
	}

	if req.Method == http.MethodConnect {
		p.handleHTTPS(conn, req)
	} else {
		p.handleHTTP(conn, req)
	}
}

func (p *HTTPProxy) handleHTTPS(conn net.Conn, req *http.Request) {
	host := req.Host
	if !strings.Contains(host, ":") {
		host = host + ":443"
	}

	// Send 200 Connection Established
	_, err := conn.Write([]byte("HTTP/1.1 200 Connection Established\r\n\r\n"))
	if err != nil {
		logrus.WithError(err).Error("Failed to send CONNECT response")
		return
	}

	// Get certificate for this host
	cert, err := p.certManager.GetCertificate(strings.Split(host, ":")[0])
	if err != nil {
		logrus.WithError(err).Error("Failed to get certificate")
		return
	}

	// Create TLS config
	tlsConfig := &tls.Config{
		Certificates: []tls.Certificate{cert},
		ServerName:   strings.Split(host, ":")[0],
	}

	// Wrap connection with TLS
	tlsConn := tls.Server(conn, tlsConfig)
	err = tlsConn.Handshake()
	if err != nil {
		logrus.WithError(err).Error("TLS handshake failed")
		return
	}

	// Now handle the actual HTTPS request
	tlsReader := bufio.NewReader(tlsConn)
	httpsReq, err := http.ReadRequest(tlsReader)
	if err != nil {
		logrus.WithError(err).Error("Failed to read HTTPS request")
		return
	}

	// Fix the URL scheme
	httpsReq.URL.Scheme = "https"
	httpsReq.URL.Host = host

	p.handleHTTPRequest(tlsConn, httpsReq)
}

func (p *HTTPProxy) handleHTTP(conn net.Conn, req *http.Request) {
	p.handleHTTPRequest(conn, req)
}

func (p *HTTPProxy) handleHTTPRequest(conn net.Conn, req *http.Request) {
	logrus.WithFields(logrus.Fields{
		"method": req.Method,
		"url":    req.URL.String(),
		"host":   req.Host,
	}).Info("Processing HTTP request")

	// Read request body
	body, err := io.ReadAll(req.Body)
	if err != nil {
		logrus.WithError(err).Error("Failed to read request body")
		return
	}
	req.Body.Close()
	
	logrus.WithField("body_length", len(body)).Debug("Read request body")

	// Intercept request
	if p.interceptor != nil {
		if err := p.interceptor.InterceptRequest(req, body); err != nil {
			logrus.WithError(err).Error("Request interception failed")
		}
	}

	// Create new request for upstream
	var bodyReader io.ReadCloser
	if len(body) > 0 {
		bodyReader = io.NopCloser(bytes.NewReader(body))
	}
	
	// Create a copy of the URL to avoid modifying the original
	targetURL := *req.URL
	if targetURL.Scheme == "" {
		targetURL.Scheme = "http"
	}
	if targetURL.Host == "" {
		targetURL.Host = req.Host
	}

	upstreamReq := &http.Request{
		Method:        req.Method,
		URL:          &targetURL,
		Proto:        req.Proto,
		ProtoMajor:   req.ProtoMajor,
		ProtoMinor:   req.ProtoMinor,
		Header:       req.Header.Clone(),
		Body:         bodyReader,
		ContentLength: int64(len(body)),
		Host:         req.Host,
	}

	// Set Content-Length header explicitly for all requests
	upstreamReq.Header.Set("Content-Length", fmt.Sprintf("%d", len(body)))

	// Remove proxy headers
	upstreamReq.Header.Del("Proxy-Connection")
	upstreamReq.Header.Del("Proxy-Authorization")

	// Create HTTP client with longer timeout for debugging
	client := &http.Client{
		Timeout: 30 * time.Second,
		Transport: &http.Transport{
			TLSClientConfig: &tls.Config{
				InsecureSkipVerify: true, // For testing purposes
			},
			DisableKeepAlives: true, // Disable keep-alive for debugging
		},
	}

	// Send request to upstream
	logrus.WithFields(logrus.Fields{
		"method": upstreamReq.Method,
		"url":    upstreamReq.URL.String(),
		"body_length": len(body),
		"content_length": upstreamReq.ContentLength,
	}).Debug("Sending request to upstream")

	resp, err := client.Do(upstreamReq)
	if err != nil {
		logrus.WithError(err).WithFields(logrus.Fields{
			"method": upstreamReq.Method,
			"url":    upstreamReq.URL.String(),
		}).Error("Failed to send request to upstream")
		p.writeErrorResponse(conn, http.StatusBadGateway, "Bad Gateway")
		return
	}
	defer resp.Body.Close()
	
	logrus.WithFields(logrus.Fields{
		"method": upstreamReq.Method,
		"url":    upstreamReq.URL.String(),
		"status": resp.StatusCode,
	}).Info("Received response from upstream")

	// Read response body
	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		logrus.WithError(err).Error("Failed to read response body")
		p.writeErrorResponse(conn, http.StatusBadGateway, "Bad Gateway")
		return
	}

	// Intercept response
	if p.interceptor != nil {
		if err := p.interceptor.InterceptResponse(req, resp, respBody); err != nil {
			logrus.WithError(err).Error("Response interception failed")
		}
	}

	// Write response back to client
	p.writeResponse(conn, resp, respBody)
}

func (p *HTTPProxy) writeResponse(conn net.Conn, resp *http.Response, body []byte) {
	writer := bufio.NewWriter(conn)

	// Write status line
	fmt.Fprintf(writer, "HTTP/1.1 %d %s\r\n", resp.StatusCode, resp.Status)

	// Write headers, but update Content-Length
	for key, values := range resp.Header {
		if strings.ToLower(key) == "content-length" {
			continue // Skip original Content-Length, we'll set our own
		}
		for _, value := range values {
			fmt.Fprintf(writer, "%s: %s\r\n", key, value)
		}
	}

	// Set correct content length
	fmt.Fprintf(writer, "Content-Length: %d\r\n", len(body))

	// End headers
	fmt.Fprintf(writer, "\r\n")

	// Write body
	writer.Write(body)
	writer.Flush()
}

func (p *HTTPProxy) writeErrorResponse(conn net.Conn, statusCode int, message string) {
	writer := bufio.NewWriter(conn)

	fmt.Fprintf(writer, "HTTP/1.1 %d %s\r\n", statusCode, message)
	fmt.Fprintf(writer, "Content-Type: text/plain\r\n")
	fmt.Fprintf(writer, "Content-Length: %d\r\n", len(message))
	fmt.Fprintf(writer, "\r\n")
	fmt.Fprintf(writer, "%s", message)

	writer.Flush()
}

func (p *HTTPProxy) GetInterceptor() RequestInterceptor {
	return p.interceptor
}