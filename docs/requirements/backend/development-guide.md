# 后端开发指南 - Claude Code 专用

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



## 🚀 快速开始

### 环境设置
```bash
# 检查Go版本
go version  # 需要 1.21+

# 初始化项目
cd backend
go mod tidy

# 创建配置文件
cp config.example.yaml config.yaml

# 启动IPC开发服务器 (默认)
go run cmd/main.go
```

### 开发命令
```bash
# IPC模式 (默认 - Electron集成)
go run cmd/main.go

# HTTP模式 (legacy - 调试和Web开发)
go run cmd/main.go --http-mode

# 运行测试
go test ./...

# 运行测试并生成覆盖率报告
go test -cover ./...

# 运行基准测试
go test -bench=. ./...

# 代码格式化
go fmt ./...

# 代码检查
go vet ./...

# 构建生产版本
go build -o bin/proxy-server cmd/main.go
```

## 📁 代码结构指南

### 模块依赖关系
```
cmd/main.go (应用入口 - 支持IPC/HTTP双模式)
├── internal/ipc (IPC通信服务)
│   ├── triple_server.go (三方IPC服务器)
│   ├── shared_data.go (共享数据中心)
│   └── handlers.go (IPC请求处理器)
├── internal/proxy (代理核心)
│   ├── mitm_proxy.go (MITM代理实现)
│   └── manager.go (代理管理器)
├── internal/cert (证书管理)
├── internal/api (RESTful API - legacy兼容)
├── internal/storage (SQLite数据存储)
├── internal/websocket (WebSocket - legacy兼容)
└── internal/interceptor (请求拦截器)
```

### 开发顺序建议
1. **数据存储** (`internal/storage/`) - SQLite数据模型
2. **MITM代理** (`internal/proxy/mitm_proxy.go`) - 核心功能 ✅
3. **证书管理** (`internal/cert/`) - HTTPS支持 ✅
4. **请求拦截器** (`internal/interceptor/`) - 数据捕获 ✅
5. **IPC服务器** (`internal/ipc/triple_server.go`) - 通信层 ✅
6. **API服务** (`internal/api/`) - legacy兼容接口层 ✅

## 🔧 代码规范

### 包结构规范
```go
// 包声明和导入
package proxy

import (
    "context"
    "fmt"
    "net/http"
    
    "github.com/gin-gonic/gin"
    "github.com/sirupsen/logrus"
)

// 常量定义
const (
    DefaultPort = 8888
    MaxConnections = 1000
)

// 类型定义
type HTTPProxy struct {
    server   *http.Server
    config   *Config
    logger   *logrus.Logger
}

// 公共方法
func NewHTTPProxy(config *Config) *HTTPProxy {
    return &HTTPProxy{
        config: config,
        logger: logrus.New(),
    }
}

// 私有方法
func (p *HTTPProxy) handleRequest(w http.ResponseWriter, r *http.Request) {
    // 实现细节
}
```

### 错误处理规范
```go
// 错误包装
func (p *HTTPProxy) Start() error {
    if err := p.validateConfig(); err != nil {
        return fmt.Errorf("配置验证失败: %w", err)
    }
    
    if err := p.startServer(); err != nil {
        return fmt.Errorf("启动服务器失败: %w", err)
    }
    
    return nil
}

// 错误日志记录
func (p *HTTPProxy) handleError(err error, context string) {
    p.logger.WithFields(logrus.Fields{
        "error": err.Error(),
        "context": context,
    }).Error("处理请求时发生错误")
}
```

### 测试规范
```go
// 文件: internal/proxy/http_test.go
func TestHTTPProxy_Start(t *testing.T) {
    config := &Config{Port: 8888}
    proxy := NewHTTPProxy(config)
    
    err := proxy.Start()
    assert.NoError(t, err)
    
    // 清理资源
    defer proxy.Stop()
}

// 表驱动测试
func TestHTTPProxy_ValidateConfig(t *testing.T) {
    tests := []struct {
        name    string
        config  *Config
        wantErr bool
    }{
        {"有效配置", &Config{Port: 8888}, false},
        {"无效端口", &Config{Port: 0}, true},
    }
    
    for _, tt := range tests {
        t.Run(tt.name, func(t *testing.T) {
            proxy := NewHTTPProxy(tt.config)
            err := proxy.validateConfig()
            if tt.wantErr {
                assert.Error(t, err)
            } else {
                assert.NoError(t, err)
            }
        })
    }
}
```

## 🐛 调试指南

### 日志配置
```go
// 开发模式 - 详细日志
logger := logrus.New()
logger.SetLevel(logrus.DebugLevel)
logger.SetFormatter(&logrus.TextFormatter{
    FullTimestamp: true,
})

// 生产模式 - JSON格式
logger.SetFormatter(&logrus.JSONFormatter{})
logger.SetLevel(logrus.InfoLevel)
```

### 常见问题解决

**端口占用问题**
```bash
# 检查端口使用情况
lsof -i :8888

# 杀死占用进程
kill -9 <PID>
```

**证书问题**
```bash
# 清理证书缓存
rm -rf ./certs/*

# 重新生成根证书
go run cmd/main.go --generate-ca
```

**内存泄漏调试**
```bash
# 启用pprof
go run cmd/main.go --pprof

# 查看内存使用
go tool pprof http://localhost:6060/debug/pprof/heap
```

## 📊 性能优化指南

### 并发处理
```go
// 使用goroutine池
type WorkerPool struct {
    workers    chan chan *ProxyTask
    workerPool chan chan *ProxyTask
    taskQueue  chan *ProxyTask
}

func (p *WorkerPool) Start(numWorkers int) {
    p.workerPool = make(chan chan *ProxyTask, numWorkers)
    for i := 0; i < numWorkers; i++ {
        worker := NewWorker(p.workerPool)
        worker.Start()
    }
}
```

### 内存管理
```go
// 使用对象池
var bufferPool = sync.Pool{
    New: func() interface{} {
        return make([]byte, 32*1024)
    },
}

func getBuffer() []byte {
    return bufferPool.Get().([]byte)
}

func putBuffer(buf []byte) {
    bufferPool.Put(buf[:0])
}
```

### 数据库优化
```go
// 批量插入
func (s *SQLiteStorage) BatchInsertRequests(requests []RequestRecord) error {
    tx, err := s.db.Begin()
    if err != nil {
        return err
    }
    defer tx.Rollback()
    
    stmt, err := tx.Prepare("INSERT INTO requests (...) VALUES (...)")
    if err != nil {
        return err
    }
    defer stmt.Close()
    
    for _, req := range requests {
        if _, err := stmt.Exec(req.ID, req.Method, req.URL); err != nil {
            return err
        }
    }
    
    return tx.Commit()
}
```

## 🧪 测试策略

### 单元测试
- 每个公共函数都要有测试
- 使用表驱动测试模式
- Mock外部依赖
- 测试覆盖率 > 80%

### 集成测试
```go
func TestProxyIntegration(t *testing.T) {
    // 启动测试服务器
    testServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        w.WriteHeader(http.StatusOK)
        w.Write([]byte("test response"))
    }))
    defer testServer.Close()
    
    // 启动代理
    proxy := NewHTTPProxy(&Config{Port: 0}) // 随机端口
    go proxy.Start()
    defer proxy.Stop()
    
    // 测试代理功能
    client := &http.Client{
        Transport: &http.Transport{
            Proxy: http.ProxyURL(proxy.URL()),
        },
    }
    
    resp, err := client.Get(testServer.URL)
    assert.NoError(t, err)
    assert.Equal(t, http.StatusOK, resp.StatusCode)
}
```

### 基准测试
```go
func BenchmarkHTTPProxy_HandleRequest(b *testing.B) {
    proxy := NewHTTPProxy(&Config{})
    
    b.ResetTimer()
    for i := 0; i < b.N; i++ {
        req := httptest.NewRequest("GET", "/test", nil)
        w := httptest.NewRecorder()
        proxy.handleRequest(w, req)
    }
}
```

## 📚 参考资源

### Go语言最佳实践
- [Effective Go](https://golang.org/doc/effective_go.html)
- [Go Code Review Comments](https://github.com/golang/go/wiki/CodeReviewComments)

### 代理服务器参考
- [HTTP/1.1 规范](https://tools.ietf.org/html/rfc7230)
- [WebSocket 规范](https://tools.ietf.org/html/rfc6455)

### 测试和性能
- [Go 测试指南](https://golang.org/pkg/testing/)
- [pprof 性能分析](https://golang.org/pkg/net/http/pprof/)