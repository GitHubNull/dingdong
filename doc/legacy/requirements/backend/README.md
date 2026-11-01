# 后端需求说明 - Golang 代理服务

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



## 技术栈概述

- **开发语言**: Go 1.21+
- **HTTP框架**: Gin (API服务) + 原生net/http (代理服务)
- **WebSocket库**: gorilla/websocket
- **数据存储**: SQLite (会话数据) + Memory (实时数据)
- **日志库**: logrus 或 zap
- **配置管理**: viper
- **测试框架**: testify
- **构建工具**: Go Modules

## 后端架构设计

### 整体架构
```
Golang 后端服务
├── HTTP/HTTPS 代理服务器
│   ├── 透明代理模式
│   ├── SSL证书管理
│   ├── 流量拦截和记录
│   └── 上游代理支持
├── WebSocket 代理服务器
│   ├── WebSocket连接管理
│   ├── 消息拦截和记录
│   └── 连接状态维护
├── API 服务层
│   ├── RESTful API
│   ├── 数据查询接口
│   └── 配置管理接口
├── 数据存储层
│   ├── 内存存储 (实时数据)
│   ├── SQLite存储 (持久化数据)
│   └── 数据序列化/反序列化
├── 安全测试引擎
│   ├── 漏洞扫描模块
│   ├── 模糊测试模块
│   └── 测试结果分析
├── 插件执行引擎
│   ├── 插件生命周期管理
│   ├── 插件优先级调度
│   ├── 插件数据管道
│   └── 插件沙箱环境
└── IPC 通信层
    ├── 与Electron主进程通信
    └── 事件广播机制
```

### 目录结构设计
```
backend/
├── cmd/
│   └── main.go              # 应用入口
├── internal/
│   ├── proxy/               # 代理服务核心
│   │   ├── http.go         # HTTP/HTTPS代理
│   │   ├── websocket.go    # WebSocket代理
│   │   ├── interceptor.go  # 流量拦截器
│   │   └── certificate.go  # 证书管理
│   ├── project/            # 项目管理系统
│   │   ├── manager.go      # 项目管理器
│   │   ├── storage.go      # 项目存储
│   │   ├── format.go       # 文件格式处理
│   │   ├── import.go       # 导入功能
│   │   ├── export.go       # 导出功能
│   │   └── models/         # 项目数据模型
│   ├── plugin/             # 插件系统
│   │   ├── engine.go       # 插件执行引擎
│   │   ├── manager.go      # 插件管理器
│   │   ├── pipeline.go     # 插件管道
│   │   ├── context.go      # 插件上下文
│   │   ├── loader.go       # 插件加载器
│   │   └── sdk/            # 插件SDK
│   ├── api/                # API服务层
│   │   ├── router.go       # 路由配置
│   │   ├── handlers/       # API处理器
│   │   └── middleware/     # 中间件
│   ├── storage/            # 数据存储层
│   │   ├── memory.go       # 内存存储
│   │   ├── sqlite.go       # SQLite存储
│   │   └── models/         # 数据模型
│   ├── security/           # 安全测试模块
│   │   ├── scanner/        # 漏洞扫描器
│   │   ├── fuzzer/         # 模糊测试器
│   │   └── analyzer/       # 结果分析器
│   ├── ipc/                # IPC通信
│   │   ├── client.go       # IPC客户端
│   │   └── events.go       # 事件定义
│   └── config/             # 配置管理
│       └── config.go       # 配置结构和加载
├── pkg/                    # 公共包
│   ├── logger/             # 日志包
│   ├── utils/              # 工具函数
│   └── constants/          # 常量定义
├── scripts/                # 构建脚本
├── tests/                  # 测试文件
└── go.mod                  # Go模块文件
```

## 核心功能需求详细说明

### 1. HTTP/HTTPS 代理服务器

#### 1.1 基础代理功能
```go
type HTTPProxy struct {
    Server   *http.Server
    Port     int
    Config   *ProxyConfig
    Storage  Storage
    Cert     *CertificateManager
}

type ProxyConfig struct {
    Port            int    `json:"port"`
    EnableHTTPS     bool   `json:"enableHttps"`
    UpstreamProxy   string `json:"upstreamProxy"`
    CertificatePath string `json:"certificatePath"`
}
```

**功能需求**:
- 支持HTTP 1.0/1.1/2.0协议
- 透明代理模式实现
- 动态端口绑定和切换
- 支持Keep-Alive连接管理
- 支持分块传输编码(Chunked Transfer)
- 支持压缩/解压缩(gzip, deflate, br)

#### 1.2 SSL/TLS 证书管理
```go
type CertificateManager struct {
    RootCA      *x509.Certificate
    RootKey     *rsa.PrivateKey
    CertCache   map[string]*tls.Certificate
    CacheMutex  sync.RWMutex
}
```

**功能需求**:
- 动态生成域名证书
- 根证书自动生成和管理
- 证书缓存机制
- 证书有效期管理
- 支持SNI (Server Name Indication)
- 支持ALPN (Application Layer Protocol Negotiation)

#### 1.3 流量拦截和记录
```go
type RequestRecord struct {
    ID            string                 `json:"id"`
    Timestamp     time.Time             `json:"timestamp"`
    Method        string                `json:"method"`
    URL           string                `json:"url"`
    Headers       map[string][]string   `json:"headers"`
    Body          []byte                `json:"body"`
    ResponseCode  int                   `json:"responseCode"`
    ResponseHeaders map[string][]string `json:"responseHeaders"`
    ResponseBody  []byte                `json:"responseBody"`
    Duration      time.Duration         `json:"duration"`
    Size          int64                 `json:"size"`
}
```

**功能需求**:
- 完整请求/响应数据捕获
- 二进制数据处理
- 大文件流式处理
- 内容类型自动识别
- 敏感数据脱敏选项
- 流量统计和分析

### 2. WebSocket 代理服务器

#### 2.1 WebSocket连接管理
```go
type WebSocketProxy struct {
    Upgrader    websocket.Upgrader
    Connections map[string]*WSConnection
    Storage     Storage
    Mutex       sync.RWMutex
}

type WSConnection struct {
    ID            string
    ClientConn    *websocket.Conn
    ServerConn    *websocket.Conn
    Messages      []WSMessage
    Status        string
    CreatedAt     time.Time
}

type WSMessage struct {
    ID        string          `json:"id"`
    ConnID    string          `json:"connId"`
    Direction string          `json:"direction"` // "client-to-server" or "server-to-client"
    Type      int             `json:"type"`      // websocket.TextMessage or websocket.BinaryMessage
    Data      []byte          `json:"data"`
    Timestamp time.Time       `json:"timestamp"`
}
```

**功能需求**:
- WebSocket握手拦截和记录
- 双向消息流量拦截
- 连接状态实时监控
- 消息类型识别(文本/二进制)
- 连接异常处理和恢复
- 多连接并发管理

#### 2.2 消息处理和存储
**功能需求**:
- 实时消息捕获和存储
- 消息序列化和反序列化
- 大消息分片处理
- 消息重放功能
- 消息修改和注入
- 连接生命周期管理

### 3. 数据存储层

#### 3.1 内存存储 (实时数据)
```go
type MemoryStorage struct {
    Requests    map[string]*RequestRecord
    WSConns     map[string]*WSConnection
    Sessions    map[string]*Session
    MaxSize     int
    Mutex       sync.RWMutex
}
```

**功能需求**:
- 高性能读写操作
- 内存使用限制和清理
- LRU缓存策略
- 并发安全访问
- 数据索引和查询优化

#### 3.2 SQLite存储 (持久化数据)
```go
type SQLiteStorage struct {
    DB       *sql.DB
    FilePath string
}

// 数据表结构
type Tables struct {
    Sessions     // 会话表
    Requests     // 请求记录表
    WSConnections // WebSocket连接表
    WSMessages   // WebSocket消息表
    Configurations // 配置表
}
```

**功能需求**:
- 会话数据持久化
- 增量数据同步
- 数据库迁移管理
- 事务处理
- 数据导入导出
- 数据压缩和归档

### 4. API服务层

#### 4.1 RESTful API接口
```go
// 主要API端点
GET    /api/proxy/status           // 获取代理状态
POST   /api/proxy/start            // 启动代理
POST   /api/proxy/stop             // 停止代理
GET    /api/requests               // 获取请求列表
GET    /api/requests/:id           // 获取请求详情
POST   /api/requests/:id/replay    // 重放请求
GET    /api/websockets             // 获取WebSocket连接列表
GET    /api/websockets/:id/messages // 获取WebSocket消息
POST   /api/sessions               // 创建新会话
GET    /api/sessions               // 获取会话列表
POST   /api/sessions/:id/export    // 导出会话
POST   /api/sessions/import        // 导入会话
GET    /api/config                 // 获取配置
PUT    /api/config                 // 更新配置
```

#### 4.2 实时数据推送
```go
type EventBroadcaster struct {
    Clients map[string]chan Event
    Mutex   sync.RWMutex
}

type Event struct {
    Type      string      `json:"type"`
    Payload   interface{} `json:"payload"`
    Timestamp time.Time   `json:"timestamp"`
}
```

**功能需求**:
- WebSocket实时事件推送
- 客户端连接管理
- 事件类型定义和处理
- 广播和单播支持
- 连接断线重连机制

### 5. 安全测试引擎

#### 5.1 漏洞扫描模块
```go
type VulnerabilityScanner struct {
    Scanners map[string]Scanner
    Rules    []ScanRule
    Results  []ScanResult
}

type Scanner interface {
    Scan(request *RequestRecord) []ScanResult
    GetType() string
}

type SQLInjectionScanner struct{}
type XSSScanner struct{}
type CSRFScanner struct{}
```

**扫描类型**:
- SQL注入检测
- XSS漏洞检测  
- CSRF漏洞检测
- 路径遍历检测
- 命令注入检测
- 敏感信息泄露检测
- 弱口令检测

#### 5.2 模糊测试模块
```go
type Fuzzer struct {
    Strategies []FuzzStrategy
    Payloads   []Payload
    Config     FuzzConfig
}

type FuzzStrategy interface {
    GeneratePayloads(original []byte) [][]byte
    GetName() string
}
```

**模糊测试策略**:
- 边界值测试
- 异常字符注入
- 格式错误测试
- 长度溢出测试
- 类型混淆测试
- 编码绕过测试

### 6. 请求重放功能

#### 6.1 单个请求重放
```go
type RequestReplayer struct {
    Client  *http.Client
    Config  ReplayConfig
}

type ReplayConfig struct {
    Timeout       time.Duration `json:"timeout"`
    MaxRetries    int          `json:"maxRetries"`
    DelayBetween  time.Duration `json:"delayBetween"`
    ModifyHeaders map[string]string `json:"modifyHeaders"`
    ModifyBody    string       `json:"modifyBody"`
}
```

**功能需求**:
- 请求参数修改
- 请求头修改
- 请求体修改
- 超时控制
- 重试机制
- 结果对比分析

#### 6.2 批量重放
```go
type BatchReplayer struct {
    Workers    int
    Queue      chan ReplayTask
    Results    chan ReplayResult
    WaitGroup  sync.WaitGroup
}
```

**功能需求**:
- 并发控制
- 进度跟踪
- 结果汇总
- 错误处理
- 性能统计

### 7. 项目管理系统设计

#### 7.1 项目文件格式

```go
type ProjectFile struct {
    // 项目元信息
    Metadata     ProjectMetadata     `json:"metadata"`
    // 项目配置
    Config       ProjectConfig       `json:"config"`
    // HTTP(S)数据
    HTTPData     HTTPDataCollection  `json:"http_data"`
    // WebSocket数据
    WSData       WSDataCollection    `json:"websocket_data"`
    // 重放历史
    ReplayHistory []ReplayRecord     `json:"replay_history"`
    // 插件状态
    PluginStates  PluginStateMap     `json:"plugin_states"`
}

type ProjectMetadata struct {
    Name          string            `json:"name"`
    Description   string            `json:"description"`
    Version       string            `json:"version"`
    Author        string            `json:"author"`
    CreatedAt     time.Time         `json:"created_at"`
    UpdatedAt     time.Time         `json:"updated_at"`
    Tags          []string          `json:"tags"`
    FileFormat    string            `json:"file_format"`
    Checksum      string            `json:"checksum"`
}
```

#### 7.2 项目配置结构

```go
type ProjectConfig struct {
    // 代理配置
    ProxyConfig   ProxySettings     `json:"proxy_config"`
    // 过滤器配置
    FilterConfig  FilterSettings    `json:"filter_config"`
    // 安全扫描配置
    SecurityConfig SecuritySettings `json:"security_config"`
    // 插件配置
    PluginConfig  PluginSettings   `json:"plugin_config"`
    // 界面配置
    UIConfig      UISettings       `json:"ui_config"`
}
```

#### 7.3 数据存储结构

```go
type HTTPDataCollection struct {
    Requests      []RequestRecord   `json:"requests"`
    Sessions      []SessionRecord   `json:"sessions"`
    Statistics    DataStatistics    `json:"statistics"`
    Metadata      DataMetadata      `json:"metadata"`
}

type WSDataCollection struct {
    Connections   []WSConnection    `json:"connections"`
    Messages      []WSMessage       `json:"messages"`
    Statistics    WSStatistics      `json:"statistics"`
}

type ReplayRecord struct {
    ID            string           `json:"id"`
    RequestID     string           `json:"request_id"`
    OriginalReq   RequestRecord    `json:"original_request"`
    ModifiedReq   RequestRecord    `json:"modified_request"`
    Response      ResponseRecord   `json:"response"`
    Timestamp     time.Time        `json:"timestamp"`
    Duration      time.Duration    `json:"duration"`
    Status        string           `json:"status"`
    Notes         string           `json:"notes"`
}
```

#### 7.4 项目管理器接口

```go
type ProjectManager interface {
    // 项目生命周期
    CreateProject(name, path string, config ProjectConfig) (*Project, error)
    OpenProject(path string) (*Project, error)
    SaveProject(project *Project) error
    CloseProject(project *Project) error
    
    // 项目操作
    ImportProject(importPath, targetPath string, format string) error
    ExportProject(project *Project, exportPath string, format string) error
    
    // 数据管理
    AddHTTPData(project *Project, data RequestRecord) error
    AddWSData(project *Project, data WSMessage) error
    AddReplayRecord(project *Project, record ReplayRecord) error
    
    // 查询和过滤
    QueryHTTPData(project *Project, filter QueryFilter) ([]RequestRecord, error)
    QueryWSData(project *Project, filter QueryFilter) ([]WSMessage, error)
    
    // 统计信息
    GetProjectStatistics(project *Project) ProjectStatistics
}
```

#### 7.5 导入导出支持

**支持的文件格式**:
- `.pproj` - 项目原生格式 (JSON/SQLite混合)
- `.har` - HTTP Archive格式导入
- `.pcap/.pcapng` - 网络包文件导入
- `.json` - JSON格式导入导出
- `.csv` - CSV格式导出
- `.xml` - XML格式导出

```go
type ImportExportManager struct {
    formatHandlers map[string]FormatHandler
}

type FormatHandler interface {
    Import(filePath string) (*ProjectData, error)
    Export(project *Project, filePath string) error
    Validate(filePath string) error
    GetSupportedExtensions() []string
}
```

### 8. 插件系统设计

#### 7.1 插件执行阶段
插件系统支持以下6个执行阶段，每个阶段都可以注册多个插件：

1. **Pre-Display** (数据展示前)
   - 在数据发送到前端展示之前执行
   - 可以修改、过滤、标记数据
   - 适用场景：数据清洗、敏感信息脱敏

2. **On-Display** (数据展示时)
   - 在数据正在展示过程中执行
   - 可以实时处理展示逻辑
   - 适用场景：实时高亮、动态格式化

3. **Post-Display** (数据展示后)
   - 在数据展示完成后执行
   - 可以进行后处理和统计
   - 适用场景：使用分析、日志记录

4. **Pre-Send** (服务器发送前)
   - 在数据发送到目标服务器之前执行
   - 可以修改请求数据
   - 适用场景：请求修改、参数注入

5. **On-Send** (服务器发送时)
   - 在数据正在发送过程中执行
   - 可以监控发送过程
   - 适用场景：实时监控、流量统计

6. **Post-Send** (服务器发送后)
   - 在数据发送完成后执行
   - 可以处理响应数据
   - 适用场景：响应分析、结果处理

#### 7.2 插件优先级系统
```go
type PluginPriority int

const (
    PrioritySystem   PluginPriority = 1   // 1-99: 系统级插件
    PriorityCore     PluginPriority = 100 // 100-499: 核心功能插件
    PriorityUser     PluginPriority = 500 // 500-999: 用户自定义插件
    PriorityCustom   PluginPriority = 1000 // 1000+: 自定义优先级
)
```

**执行规则**:
- 级别序号越小，执行越靠前（1 < 2 < 3 ...）
- 同级别插件按注册顺序执行
- 支持动态调整优先级

#### 7.3 插件数据管道
```go
type PluginContext struct {
    // 基础数据
    RequestData   *RequestRecord      `json:"requestData"`
    ResponseData  *ResponseRecord     `json:"responseData"`
    WebSocketData *WebSocketMessage   `json:"webSocketData"`
    
    // 管道数据 - 插件间传递的数据
    PipelineData  map[string]interface{} `json:"pipelineData"`
    Metadata      map[string]interface{} `json:"metadata"`
    
    // 执行信息
    Stage         string              `json:"stage"`
    Priority      int                 `json:"priority"`
    Timestamp     time.Time           `json:"timestamp"`
    PluginChain   []string            `json:"pluginChain"`
    
    // 控制信号
    Skip          bool                `json:"skip"`         // 跳过后续插件
    Abort         bool                `json:"abort"`        // 中止执行
    Modified      bool                `json:"modified"`     // 数据是否被修改
    
    // 错误处理
    Errors        []error             `json:"errors"`
    Warnings      []string            `json:"warnings"`
}
```

#### 7.4 插件接口定义
```go
type Plugin interface {
    // 基础信息
    Name() string
    Version() string
    Description() string
    Author() string
    Priority() int
    
    // 生命周期
    Initialize(config map[string]interface{}) error
    Execute(ctx *PluginContext) error
    Finalize() error
    
    // 支持的阶段
    SupportedStages() []string
    
    // 配置管理
    GetConfig() map[string]interface{}
    SetConfig(config map[string]interface{}) error
    ValidateConfig(config map[string]interface{}) error
}
```

#### 7.5 插件管理器
```go
type PluginManager struct {
    plugins        map[string]Plugin
    stagePlugins   map[string][]Plugin  // 按阶段分组的插件
    priorityQueue  *PriorityQueue       // 优先级队列
    loadedPlugins  map[string]bool      // 已加载插件状态
    pluginConfigs  map[string]map[string]interface{}
    mutex          sync.RWMutex
}

func (pm *PluginManager) RegisterPlugin(plugin Plugin) error
func (pm *PluginManager) UnregisterPlugin(name string) error
func (pm *PluginManager) ExecuteStage(stage string, ctx *PluginContext) error
func (pm *PluginManager) ListPlugins() []PluginInfo
func (pm *PluginManager) EnablePlugin(name string) error
func (pm *PluginManager) DisablePlugin(name string) error
```

#### 7.6 插件加载器
```go
type PluginLoader struct {
    pluginDirs     []string
    loadedPlugins  map[string]*PluginInstance
    watchers       map[string]*fsnotify.Watcher
    runtimes       map[PluginFormat]PluginRuntime
}

// 支持多种插件格式
type PluginFormat int

const (
    PluginGo         PluginFormat = iota // Go编译的插件
    PluginTypeScript                     // TypeScript插件
    PluginPython3                        // Python3插件 (新增)
    PluginKotlin                         // Kotlin插件 (新增)
)

// 插件运行时接口
type PluginRuntime interface {
    LoadPlugin(path string) (Plugin, error)
    UnloadPlugin(plugin Plugin) error
    GetSupportedExtensions() []string
    IsHealthy() bool
}
```

#### 7.7 插件模块范围
```go
type PluginScope int

const (
    ScopeProxy   PluginScope = iota // 代理模块
    ScopeReplay                     // 重放模块  
    ScopeScanner                    // 扫描模块
)

type PluginMetadata struct {
    Name        string        `json:"name"`
    Version     string        `json:"version"`
    Language    PluginFormat  `json:"language"`
    Scopes      []PluginScope `json:"scopes"`      // 插件作用范围
    Priority    int           `json:"priority"`
    Dependencies []string     `json:"dependencies"`
}
```

#### 7.8 多语言插件运行时

**Python3插件运行时**
```go
type Python3Runtime struct {
    interpreter *python3.Interpreter
    virtualEnv  string
    packagePath string
}

func (r *Python3Runtime) LoadPlugin(path string) (Plugin, error) {
    // 加载Python插件模块
    module := r.interpreter.LoadModule(path)
    return &Python3Plugin{module: module}, nil
}
```

**TypeScript插件运行时**
```go
type TypeScriptRuntime struct {
    compiler   *typescript.Compiler
    v8Engine   *v8.Engine
    tempDir    string
    compilerOptions map[string]interface{}
}

func (r *TypeScriptRuntime) LoadPlugin(path string) (Plugin, error) {
    // 编译TypeScript为JavaScript
    jsCode, err := r.compiler.CompileFile(path)
    if err != nil {
        return nil, err
    }
    
    // 在V8引擎中执行
    plugin := r.v8Engine.LoadScript(jsCode)
    return &TypeScriptPlugin{plugin: plugin}, nil
}
```

**Kotlin插件运行时**
```go
type KotlinRuntime struct {
    jvm       *kotlin.JVM
    classpath string
    jarFiles  []string
}

func (r *KotlinRuntime) LoadPlugin(path string) (Plugin, error) {
    // 加载Kotlin编译的JAR文件
    class := r.jvm.LoadClass(path)
    return &KotlinPlugin{class: class}, nil
}
```

### 8. 配置管理

#### 7.1 应用配置
```go
type AppConfig struct {
    Server   ServerConfig   `yaml:"server"`
    Proxy    ProxyConfig    `yaml:"proxy"`
    Storage  StorageConfig  `yaml:"storage"`
    Security SecurityConfig `yaml:"security"`
    Logging  LoggingConfig  `yaml:"logging"`
}
```

**配置项**:
- 代理服务器设置
- 数据存储配置
- 安全策略配置
- 日志级别配置
- 性能优化参数

### 8. 性能优化需求

#### 8.1 并发处理
- Go协程池管理
- 连接池复用
- 内存池优化
- 无锁数据结构使用

#### 8.2 内存管理
- 内存使用监控
- 垃圾回收优化
- 内存泄漏检测
- 大对象处理优化

#### 8.3 网络优化
- 连接复用
- 缓冲区大小优化
- 网络超时设置
- 流量控制机制

### 9. 日志和监控

#### 9.1 日志系统
```go
type Logger struct {
    Level      string
    Output     string
    MaxSize    int
    MaxBackups int
    MaxAge     int
}
```

**日志需求**:
- 结构化日志输出
- 日志级别控制
- 日志轮转机制
- 异步日志写入
- 日志检索和分析

#### 9.2 监控指标
- 代理请求QPS
- 响应时间统计
- 内存使用情况
- 错误率统计
- 连接数监控

### 10. 测试需求

#### 10.1 单元测试
- 核心功能单元测试
- Mock对象使用
- 测试覆盖率 >85%
- 基准测试

#### 10.2 集成测试
- 代理功能集成测试
- API接口测试
- 数据存储测试
- 并发压力测试

#### 10.3 性能测试
- 高并发负载测试
- 内存泄漏测试
- 长时间运行稳定性测试 