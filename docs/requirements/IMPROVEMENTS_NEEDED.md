# 项目需求改进建议 (精简版)

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



## 🔧 核心技术细节补充

### 1. 证书管理简化（已修正）
证书管理需求已移至 `certificate-simple.md`，仅保留代理抓包工具的实际需求，不再进行过度复杂的企业级设计。

### 2. 性能指标明确化

#### 2.1 负载测试基准
```yaml
performance_benchmarks:
  # HTTP代理性能
  http_proxy:
    target_rps: 1000
    max_concurrent_connections: 5000
    response_time_p95: "100ms"
    response_time_p99: "500ms"
    memory_usage_limit: "512MB"
  
  # WebSocket代理性能
  websocket_proxy:
    max_concurrent_connections: 1000
    messages_per_second: 10000
    message_size_limit: "1MB"
    connection_duration_limit: "24h"
  
  # 数据处理性能
  data_processing:
    max_requests_per_project: 1000000
    max_project_file_size: "2GB"
    query_response_time: "1s"
    index_build_time: "30s"
```

#### 2.2 基础监控
```yaml
monitoring:
  # 系统监控
  system:
    metrics:
      - "cpu_usage"
      - "memory_usage"
      - "disk_usage"
      - "network_io"
    collection_interval: "30s"
    retention_period: "7d"
  
  # 应用监控
  application:
    metrics:
      - "proxy_rps"
      - "active_connections"
      - "plugin_execution_time"
      - "error_rate"
    alerts:
      high_cpu: "> 80%"
      high_memory: "> 85%"
      high_error_rate: "> 5%"
```

### 3. 插件系统基础实现

#### 3.1 Go插件引擎
```go
// 基础的Go插件加载机制
type GoPluginEngine struct {
    pluginDir     string
    loadedPlugins map[string]*plugin.Plugin
    mutex         sync.RWMutex
}

func (gpe *GoPluginEngine) LoadPlugin(path string) error {
    // 1. 编译插件
    // 2. 加载符号
    // 3. 注册插件
    // 4. 基础安全检查
}
```

#### 3.2 基础沙箱机制
```yaml
# 简化的插件沙箱配置
plugin_sandbox:
  resource_limits:
    max_memory: "128MB"
    max_cpu_time: "30s"
    max_file_size: "10MB"
  
  # 文件系统权限（简化）
  filesystem:
    allowed_paths:
      - "/tmp/plugin-{id}/"
      - "{plugin_dir}/data/"
    forbidden_paths:
      - "/etc/"
      - "/sys/"
```

## 🔄 跨平台兼容性

### 4. 基础证书安装机制
```typescript
// 简化的跨平台证书安装实现
interface CertificateInstaller {
  // Windows实现
  windows: {
    method: "certlm.exe";
    store: "ROOT";
    installation: {
      command: "certlm.exe -add -c {cert_path} -s ROOT";
    };
  };
  
  // macOS实现
  macos: {
    method: "security";
    keychain: "/Library/Keychains/System.keychain";
    installation: {
      command: "sudo security add-trusted-cert -d -r trustRoot -k {keychain} {cert_path}";
    };
  };
  
  // Linux实现
  linux: {
    method: "update-ca-certificates";
    path: "/usr/local/share/ca-certificates/";
    installation: {
      copy: "sudo cp {cert_path} /usr/local/share/ca-certificates/{cert_name}.crt";
      update: "sudo update-ca-certificates";
    };
  };
}
```

## 🎯 用户体验改进

### 5. 基础错误处理
```typescript
// 简化的错误处理机制
interface ErrorHandling {
  errorCategories: {
    network: {
      types: ["connection_failed", "timeout", "dns_resolution"];
      recovery: ["retry", "change_server", "offline_mode"];
    };
    
    certificate: {
      types: ["installation_failed", "invalid_certificate"];
      recovery: ["manual_installation", "generate_new"];
    };
    
    plugin: {
      types: ["load_failed", "execution_error"];
      recovery: ["disable_plugin", "reinstall"];
    };
  };
}
```

### 6. 数据导入导出优化
```yaml
# 增强的导入导出功能
import_export:
  # 支持格式
  formats:
    - "HAR" # HTTP Archive
    - "JSON" # 自定义JSON格式
    - "CSV" # 简单数据导出
    - "PCAP" # 网络包格式（基础支持）
  
  # 性能优化
  performance:
    streaming: true # 流式处理大文件
    batch_size: 1000 # 批处理大小
    compression: true # 自动压缩
```

## 📋 实施优先级建议

### 高优先级（Phase 1-2 实现）
1. **基础性能监控** - 简单的CPU/内存监控
2. **证书安装指导** - 跨平台证书安装说明
3. **基础错误处理** - 友好的错误提示和处理
4. **Go插件基础支持** - 简单的Go插件加载

### 中优先级（Phase 3 实现）
1. 插件沙箱机制
2. 数据导入导出优化
3. 基础的性能测试工具

### 低优先级（Phase 4+ 实现）
1. 高级监控和告警
2. 复杂的插件生态
3. 企业级功能

## 💡 关键原则

1. **简单优先** - 避免过度设计，专注核心需求
2. **渐进增强** - 从基础功能开始，逐步添加高级功能
3. **用户体验** - 优先解决用户实际遇到的问题
4. **性能实用** - 监控指标要实用，不追求完美
5. **跨平台兼容** - 考虑Windows/macOS/Linux的差异

这些改进建议专注于项目的实际需求，避免了过度复杂的企业级功能，更符合代理抓包工具的定位。

---

## 🐛 当前已知问题和修复计划

### 已记录问题 (2025-07-05)

#### 🚨 高优先级问题

**P1-001: 拦截功能完全不生效**
- **问题描述**: 拦截开关可以切换，但实际不会拦截请求，所有请求继续正常转发
- **影响范围**: 拦截功能模块，影响手动测试和漏洞挖掘工作流
- **发现时间**: 2025-07-05 23:10
- **当前状态**: 待修复
- **可能原因**:
  1. 前端拦截切换调用后端API失败
  2. 后端拦截逻辑未实现或未正确集成到代理流程
  3. 代理服务器没有在请求转发前检查拦截状态
  4. 拦截规则配置有问题或默认规则缺失
- **修复计划**:
  1. 检查前端API调用（`handleInterceptToggle`方法）
  2. 验证后端拦截接口实现（`/api/v1/proxy/intercept`）
  3. 检查代理服务器集成拦截器检查逻辑
  4. 实现拦截队列管理和Forward/Drop操作
- **预计修复时间**: 1-2天
- **负责模块**: 
  - `frontend/src/components/panels/EnhancedRequestListPanel.vue`
  - `backend/internal/api/handlers.go` (ToggleIntercept方法)
  - `backend/internal/proxy/mitm_proxy.go` (集成拦截检查)
  - `backend/internal/interceptor/request_interceptor.go`

#### ✅ 已修复问题

**P1-002: HTTP响应状态码显示"0 Unknown"** ✅ (已修复 2025-07-05)
- **问题**: 所有HTTP响应显示错误状态码
- **解决方案**: 实现精确请求-响应匹配机制和重试逻辑

**P1-003: WebSocket推送数据字段名不匹配** ✅ (已修复 2025-07-05)
- **问题**: 后端推送status_code，前端期望statusCode
- **解决方案**: 实现字段名兼容映射

**P1-004: 中文字符显示乱码** ✅ (已修复 2025-07-05)
- **问题**: UTF-8字符在base64解码时出现乱码
- **解决方案**: 使用TextDecoder API正确处理UTF-8编码

**P1-005: 递归捕获本地API请求** ✅ (已修复 2025-07-05)
- **问题**: 前端API请求被代理自己捕获
- **解决方案**: 实现智能请求过滤器