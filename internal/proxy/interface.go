package proxy

import "context"

// ProxyServer defines the common interface for HTTP proxy implementations
type ProxyServer interface {
	Start() error
	StartWithContext(ctx context.Context) error
	Stop() error
	IsRunning() bool
	GetPort() int
	GetInterceptor() RequestInterceptor
}

// Ensure both implementations satisfy the interface
var _ ProxyServer = (*HTTPProxy)(nil)
var _ ProxyServer = (*MitmProxy)(nil)