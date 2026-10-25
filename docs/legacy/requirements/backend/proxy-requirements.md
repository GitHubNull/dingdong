# 后端代理服务需求说明

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



## 1. 代理服务概述

代理服务是安全测试工具的核心组件，负责拦截、分析和转发HTTP(S)和WebSocket流量。采用Golang实现，提供高性能、低延迟的代理功能，统一使用8888端口处理所有协议的代理请求。

## 2. HTTP/HTTPS代理服务

### 2.1 基础代理功能
**协议支持**:
- HTTP/1.0 协议支持
- HTTP/1.1 协议支持 (重点)
- HTTP/2 协议支持 (可选)
- HTTPS透明代理
- Keep-Alive连接管理
- 分块传输编码支持

**代理模式**:
- 透明代理模式 (主要)
- 正向代理模式
- 反向代理模式 (可选)
- SOCKS代理支持 (可选)

**技术实现**:
```go
// internal/proxy/http.go
type HTTPProxy struct {
    Server      *http.Server
    Config      *ProxyConfig
    Storage     Storage
    Cert        *CertificateManager
    Interceptor *RequestInterceptor
    Plugin      *PluginManager
}

type ProxyConfig struct {
    Port            int    `yaml:"port"`           // 统一端口8888
    EnableHTTPS     bool   `yaml:"enable_https"`
    CertPath        string `yaml:"cert_path"`
    UpstreamProxy   string `yaml:"upstream_proxy"`
    MaxConnections  int    `yaml:"max_connections"`
    ReadTimeout     time.Duration `yaml:"read_timeout"`
    WriteTimeout    time.Duration `yaml:"write_timeout"`
    IdleTimeout     time.Duration `yaml:"idle_timeout"`
}
```

### 2.2 HTTPS流量处理
**SSL/TLS支持**:
- 自动根证书生成
- 动态域名证书生成
- 证书缓存管理
- SNI (Server Name Indication) 支持
- TLS 1.2/1.3 协议支持

**证书管理**:
```go
// internal/proxy/cert.go
type CertificateManager struct {
    RootCA      *x509.Certificate
    RootKey     *rsa.PrivateKey
    CertCache   map[string]*tls.Certificate
    CertPath    string
    mutex       sync.RWMutex
}

func (cm *CertificateManager) GenerateRootCA() error
func (cm *CertificateManager) GenerateCertForHost(host string) (*tls.Certificate, error)
func (cm *CertificateManager) GetTLSConfig() *tls.Config
func (cm *CertificateManager) InstallRootCA() error
```

**HTTPS拦截流程**:
1. 客户端发起HTTPS连接
2. 代理服务器接收CONNECT请求
3. 动态生成目标域名证书
4. 建立与客户端的TLS连接
5. 建立与目标服务器的TLS连接
6. 解密、分析、记录流量
7. 转发请求和响应

### 2.3 请求拦截和处理
**请求拦截器**:
```go
// internal/proxy/interceptor.go
type RequestInterceptor struct {
    Storage     Storage
    Plugin      *PluginManager
    Filter      *RequestFilter
    Modifier    *RequestModifier
}

type InterceptedRequest struct {
    ID          string
    Timestamp   time.Time
    Method      string
    URL         *url.URL
    Headers     http.Header
    Body        []byte
    RemoteAddr  string
    UserAgent   string
    Referer     string
}

type InterceptedResponse struct {
    StatusCode  int
    Headers     http.Header
    Body        []byte
    Duration    time.Duration
    Size        int64
}
```

**拦截处理流程**:
1. 接收原始HTTP请求
2. 解析请求头和请求体
3. 执行Pre-Send插件
4. 应用请求过滤器
5. 记录请求数据
6. 转发到目标服务器
7. 接收响应数据
8. 执行Post-Send插件
9. 记录响应数据
10. 返回响应给客户端

### 2.4 连接管理
**连接池管理**:
```go
// internal/proxy/pool.go
type ConnectionPool struct {
    MaxConnections  int
    IdleTimeout     time.Duration
    connections     map[string]*Connection
    mutex           sync.RWMutex
}

type Connection struct {
    RemoteAddr  string
    Conn        net.Conn
    LastUsed    time.Time
    RequestCount int
}
```

**性能优化**:
- HTTP Keep-Alive支持
- 连接复用机制
- 连接超时管理
- 并发连接限制
- 内存使用优化

## 3. WebSocket代理服务

### 3.1 WebSocket协议支持
**协议特性**:
- WebSocket握手拦截
- 双向消息流拦截
- 消息类型识别 (文本/二进制)
- 连接状态管理
- Ping/Pong心跳处理
- 连接关闭处理

**技术实现**:
```go
// internal/proxy/websocket.go
type WebSocketProxy struct {
    Server      *http.Server
    Upgrader    websocket.Upgrader
    Connections map[string]*WSConnection
    Storage     Storage
    Plugin      *PluginManager
    mutex       sync.RWMutex
}

type WSConnection struct {
    ID              string
    ClientConn      *websocket.Conn
    ServerConn      *websocket.Conn
    URL             *url.URL
    StartTime       time.Time
    LastActivity    time.Time
    MessageCount    int64
    BytesReceived   int64
    BytesSent       int64
    Status          ConnectionStatus
}

type WSMessage struct {
    ID          string
    ConnectionID string
    Timestamp   time.Time
    Direction   MessageDirection // Inbound/Outbound
    Type        MessageType      // Text/Binary/Ping/Pong/Close
    Data        []byte
    Size        int
}
```

### 3.2 WebSocket消息处理
**消息拦截流程**:
1. 拦截WebSocket握手请求
2. 建立客户端和服务器连接
3. 启动消息转发协程
4. 拦截双向消息流
5. 执行插件处理
6. 记录消息数据
7. 转发消息
8. 处理连接关闭

**消息类型处理**:
```go
type MessageType int

const (
    TextMessage   MessageType = iota
    BinaryMessage
    PingMessage
    PongMessage
    CloseMessage
)

func (ws *WebSocketProxy) handleMessage(conn *WSConnection, msgType int, data []byte) error {
    message := &WSMessage{
        ID:           generateID(),
        ConnectionID: conn.ID,
        Timestamp:    time.Now(),
        Type:         MessageType(msgType),
        Data:         data,
        Size:         len(data),
    }
    
    // 执行插件处理
    if err := ws.Plugin.ExecuteStage("pre-send", message); err != nil {
        return err
    }
    
    // 存储消息
    if err := ws.Storage.SaveWSMessage(message); err != nil {
        return err
    }
    
    // 转发消息
    return ws.forwardMessage(conn, msgType, data)
}
```

### 3.3 连接状态管理
**连接生命周期**:
- 连接建立
- 活跃通信
- 空闲状态
- 连接关闭
- 异常断开

**状态监控**:
```go
type ConnectionStatus int

const (
    Connecting ConnectionStatus = iota
    Connected
    Idle
    Closing
    Closed
    Error
)

func (ws *WebSocketProxy) monitorConnection(conn *WSConnection) {
    ticker := time.NewTicker(30 * time.Second)
    defer ticker.Stop()
    
    for {
        select {
        case <-ticker.C:
            if time.Since(conn.LastActivity) > 5*time.Minute {
                conn.Status = Idle
            }
        case <-conn.Done:
            conn.Status = Closed
            return
        }
    }
}
```

## 4. 代理配置管理

### 4.1 配置结构
**配置文件格式** (YAML):
```yaml
proxy:
  # 统一端口配置
  port: 8888                    # HTTP/HTTPS/WebSocket统一端口
  
  # HTTPS配置
  enable_https: true
  cert_path: "./certs"
  auto_cert: true
  
  # 性能配置
  max_connections: 1000
  read_timeout: "30s"
  write_timeout: "30s"
  idle_timeout: "120s"
  
  # 上游代理
  upstream_proxy: ""            # 可选的上游代理
  
  # 缓冲区配置
  read_buffer_size: 4096
  write_buffer_size: 4096
  
  # WebSocket配置
  websocket:
    enable: true
    max_message_size: 1048576   # 1MB
    ping_period: "54s"
    pong_wait: "60s"
    write_wait: "10s"
```

### 4.2 配置加载和验证
**配置管理器**:
```go
// internal/config/proxy.go
type ProxyConfigManager struct {
    config     *ProxyConfig
    configPath string
    mutex      sync.RWMutex
}

func (pcm *ProxyConfigManager) LoadConfig(path string) error
func (pcm *ProxyConfigManager) ValidateConfig() error
func (pcm *ProxyConfigManager) ReloadConfig() error
func (pcm *ProxyConfigManager) GetConfig() *ProxyConfig
```

**配置验证规则**:
- 端口范围验证 (1024-65535)
- 证书路径有效性检查
- 超时时间合理性验证
- 上游代理格式验证
- 缓冲区大小限制

## 5. 流量过滤系统

### 5.1 过滤器架构
**过滤器接口**:
```go
// internal/proxy/filter.go
type RequestFilter interface {
    ShouldIntercept(req *http.Request) bool
    GetFilterName() string
    GetPriority() int
}

type FilterManager struct {
    filters []RequestFilter
    config  *FilterConfig
}

type FilterConfig struct {
    EnableFiltering bool     `yaml:"enable_filtering"`
    IncludePatterns []string `yaml:"include_patterns"`
    ExcludePatterns []string `yaml:"exclude_patterns"`
    MethodFilters   []string `yaml:"method_filters"`
    StatusFilters   []int    `yaml:"status_filters"`
    ContentTypes    []string `yaml:"content_types"`
}
```

### 5.2 内置过滤器
**URL模式过滤器**:
```go
type URLPatternFilter struct {
    IncludePatterns []*regexp.Regexp
    ExcludePatterns []*regexp.Regexp
}

func (f *URLPatternFilter) ShouldIntercept(req *http.Request) bool {
    url := req.URL.String()
    
    // 检查排除模式
    for _, pattern := range f.ExcludePatterns {
        if pattern.MatchString(url) {
            return false
        }
    }
    
    // 检查包含模式
    if len(f.IncludePatterns) == 0 {
        return true
    }
    
    for _, pattern := range f.IncludePatterns {
        if pattern.MatchString(url) {
            return true
        }
    }
    
    return false
}
```

**HTTP方法过滤器**:
```go
type MethodFilter struct {
    AllowedMethods map[string]bool
}

func (f *MethodFilter) ShouldIntercept(req *http.Request) bool {
    if len(f.AllowedMethods) == 0 {
        return true
    }
    return f.AllowedMethods[req.Method]
}
```

**内容类型过滤器**:
```go
type ContentTypeFilter struct {
    AllowedTypes map[string]bool
}

func (f *ContentTypeFilter) ShouldIntercept(req *http.Request) bool {
    contentType := req.Header.Get("Content-Type")
    if contentType == "" {
        return true
    }
    
    // 解析主要内容类型
    mainType := strings.Split(contentType, ";")[0]
    return f.AllowedTypes[mainType]
}
```

### 5.3 动态过滤配置
**运行时过滤器更新**:
```go
func (fm *FilterManager) UpdateFilters(config *FilterConfig) error {
    fm.config = config
    
    // 重新构建过滤器链
    fm.filters = []RequestFilter{}
    
    if len(config.IncludePatterns) > 0 || len(config.ExcludePatterns) > 0 {
        urlFilter := NewURLPatternFilter(config.IncludePatterns, config.ExcludePatterns)
        fm.filters = append(fm.filters, urlFilter)
    }
    
    if len(config.MethodFilters) > 0 {
        methodFilter := NewMethodFilter(config.MethodFilters)
        fm.filters = append(fm.filters, methodFilter)
    }
    
    if len(config.ContentTypes) > 0 {
        contentFilter := NewContentTypeFilter(config.ContentTypes)
        fm.filters = append(fm.filters, contentFilter)
    }
    
    return nil
}
```

## 6. 错误处理和日志

### 6.1 错误处理策略
**错误分类**:
- 网络连接错误
- SSL/TLS握手错误
- HTTP协议解析错误
- WebSocket升级错误
- 上游服务器错误
- 内部处理错误

**错误处理机制**:
```go
// internal/proxy/error.go
type ProxyError struct {
    Type        ErrorType
    Message     string
    Cause       error
    Timestamp   time.Time
    RequestID   string
    RemoteAddr  string
}

type ErrorType int

const (
    NetworkError ErrorType = iota
    TLSError
    ProtocolError
    UpstreamError
    InternalError
)

func (pe *ProxyError) Error() string {
    return fmt.Sprintf("[%s] %s: %s", pe.Type, pe.RequestID, pe.Message)
}
```

### 6.2 日志系统
**日志配置**:
```go
// internal/proxy/logger.go
type ProxyLogger struct {
    logger    *logrus.Logger
    level     logrus.Level
    formatter logrus.Formatter
}

func NewProxyLogger(config *LogConfig) *ProxyLogger {
    logger := logrus.New()
    
    // 设置日志级别
    logger.SetLevel(config.Level)
    
    // 设置输出格式
    if config.Format == "json" {
        logger.SetFormatter(&logrus.JSONFormatter{})
    } else {
        logger.SetFormatter(&logrus.TextFormatter{
            FullTimestamp: true,
        })
    }
    
    // 设置输出目标
    if config.Output == "file" {
        file, err := os.OpenFile(config.FilePath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0666)
        if err == nil {
            logger.SetOutput(file)
        }
    }
    
    return &ProxyLogger{logger: logger}
}
```

**日志记录**:
```go
func (p *HTTPProxy) logRequest(req *InterceptedRequest, resp *InterceptedResponse, err error) {
    fields := logrus.Fields{
        "request_id":   req.ID,
        "method":       req.Method,
        "url":          req.URL.String(),
        "status_code":  resp.StatusCode,
        "duration":     resp.Duration,
        "size":         resp.Size,
        "remote_addr":  req.RemoteAddr,
        "user_agent":   req.UserAgent,
    }
    
    if err != nil {
        p.logger.WithFields(fields).WithError(err).Error("Request processing failed")
    } else {
        p.logger.WithFields(fields).Info("Request processed successfully")
    }
}
```

## 7. 性能优化

### 7.1 并发处理
**Goroutine池管理**:
```go
// internal/proxy/worker.go
type WorkerPool struct {
    workers    chan chan *ProxyTask
    workerPool chan chan *ProxyTask
    taskQueue  chan *ProxyTask
    quit       chan bool
    wg         sync.WaitGroup
}

type ProxyTask struct {
    Type    TaskType
    Request *http.Request
    Writer  http.ResponseWriter
    Done    chan error
}

func (wp *WorkerPool) Start(numWorkers int) {
    wp.workerPool = make(chan chan *ProxyTask, numWorkers)
    wp.taskQueue = make(chan *ProxyTask, numWorkers*2)
    
    for i := 0; i < numWorkers; i++ {
        worker := NewWorker(wp.workerPool)
        worker.Start()
    }
    
    go wp.dispatch()
}
```

### 7.2 内存管理
**缓冲区池**:
```go
// internal/proxy/buffer.go
var (
    bufferPool = sync.Pool{
        New: func() interface{} {
            return make([]byte, 32*1024) // 32KB buffer
        },
    }
)

func getBuffer() []byte {
    return bufferPool.Get().([]byte)
}

func putBuffer(buf []byte) {
    if cap(buf) == 32*1024 {
        bufferPool.Put(buf[:0])
    }
}
```

**内存使用监控**:
```go
func (p *HTTPProxy) monitorMemoryUsage() {
    ticker := time.NewTicker(30 * time.Second)
    defer ticker.Stop()
    
    for {
        select {
        case <-ticker.C:
            var m runtime.MemStats
            runtime.GC()
            runtime.ReadMemStats(&m)
            
            if m.Alloc > p.config.MaxMemoryUsage {
                p.logger.Warn("Memory usage exceeds limit", 
                    "current", m.Alloc, 
                    "limit", p.config.MaxMemoryUsage)
                
                // 触发内存清理
                p.cleanupMemory()
            }
        case <-p.quit:
            return
        }
    }
}
```

### 7.3 网络优化
**TCP参数优化**:
```go
func (p *HTTPProxy) optimizeTCPConnection(conn net.Conn) error {
    if tcpConn, ok := conn.(*net.TCPConn); ok {
        // 启用TCP_NODELAY
        if err := tcpConn.SetNoDelay(true); err != nil {
            return err
        }
        
        // 设置Keep-Alive
        if err := tcpConn.SetKeepAlive(true); err != nil {
            return err
        }
        
        // 设置Keep-Alive间隔
        if err := tcpConn.SetKeepAlivePeriod(30 * time.Second); err != nil {
            return err
        }
    }
    
    return nil
}
```

## 8. 安全性要求

### 8.1 证书安全
**证书生成安全**:
- 使用强随机数生成器
- RSA 2048位或更高密钥长度
- 证书有效期限制
- 证书撤销机制

### 8.2 数据安全
**敏感数据处理**:
- 内存中敏感数据及时清理
- 日志中敏感信息脱敏
- 证书私钥安全存储
- 用户认证信息保护

### 8.3 网络安全
**连接安全**:
- 防止SSL/TLS降级攻击
- 验证上游服务器证书
- 防止中间人攻击
- 连接超时保护

## 9. 监控和统计

### 9.1 性能指标
**关键指标**:
- 请求处理速度 (RPS)
- 平均响应时间
- 并发连接数
- 内存使用量
- CPU使用率
- 网络吞吐量

### 9.2 统计数据收集
**统计信息**:
```go
// internal/proxy/stats.go
type ProxyStats struct {
    StartTime           time.Time
    TotalRequests       int64
    TotalResponses      int64
    TotalBytes          int64
    ActiveConnections   int64
    AverageResponseTime time.Duration
    ErrorCount          int64
    
    // HTTP统计
    HTTPStats struct {
        MethodCounts    map[string]int64
        StatusCounts    map[int]int64
        ContentTypes    map[string]int64
    }
    
    // WebSocket统计
    WSStats struct {
        ActiveConnections int64
        TotalMessages     int64
        MessageTypes      map[MessageType]int64
    }
    
    mutex sync.RWMutex
}
```

## 10. 测试要求

### 10.1 单元测试
**测试覆盖**:
- HTTP代理核心功能
- HTTPS证书管理
- WebSocket消息处理
- 过滤器逻辑
- 错误处理机制

### 10.2 集成测试
**测试场景**:
- 端到端代理流程
- 高并发压力测试
- 长连接稳定性测试
- 异常情况处理测试

### 10.3 性能测试
**性能基准**:
- 支持1000+并发连接
- 请求处理延迟 < 10ms
- 内存使用 < 512MB
- CPU使用率 < 80% 