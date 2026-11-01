# 插件系统设计文档

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



## 1. 插件系统概述

本代理抓包工具的插件系统为用户提供了强大的扩展能力，允许在数据处理的关键阶段注入自定义逻辑。插件系统采用管道式架构，支持插件间数据传递，并提供优先级调度机制。

### 1.1 设计目标

- **高扩展性**: 支持多种插件开发语言和格式
- **高性能**: 最小化插件执行开销
- **安全性**: 提供沙箱环境隔离插件执行
- **易用性**: 提供简洁的API和开发工具链
- **稳定性**: 插件异常不影响主程序运行

### 1.2 核心特性

- 🔧 支持Go、TypeScript、Python3、Kotlin插件
- 🎯 6个执行阶段的精确控制
- 📊 优先级调度和插件链管理
- 🔄 管道式数据传递机制
- 🛡️ 安全沙箱执行环境
- 📈 实时插件执行统计
- 🔌 热插拔支持
- 🎛️ 插件模块范围管理（代理、重放、扫描）

## 2. 插件执行阶段

### 2.1 阶段定义

插件系统在数据处理流程中定义了6个关键执行阶段：

#### 2.1.1 Pre-Display (数据展示前)
**执行时机**: 数据发送到前端展示之前
**主要用途**:
- 数据清洗和预处理
- 敏感信息脱敏
- 数据格式转换
- 恶意内容过滤

#### 2.1.2 On-Display (数据展示时)
**执行时机**: 数据正在前端展示过程中
**主要用途**:
- 实时高亮和标记
- 动态格式化
- 交互增强
- 可视化处理

#### 2.1.3 Post-Display (数据展示后)
**执行时机**: 数据展示完成后
**主要用途**:
- 使用统计收集
- 行为分析记录
- 审计日志生成
- 数据归档

#### 2.1.4 Pre-Send (服务器发送前)
**执行时机**: 数据发送到目标服务器之前
**主要用途**:
- 请求参数修改
- 恶意载荷注入
- 认证信息替换
- 请求重写

#### 2.1.5 On-Send (服务器发送时)
**执行时机**: 数据正在发送过程中
**主要用途**:
- 流量监控统计
- 实时速率控制
- 异常检测告警
- 网络性能分析

#### 2.1.6 Post-Send (服务器发送后)
**执行时机**: 数据发送完成后
**主要用途**:
- 响应结果分析
- 漏洞特征识别
- 性能指标记录
- 结果缓存

## 3. 插件优先级系统

### 3.1 优先级分类

插件优先级分为以下类别：
- **1-99**: 系统级插件 (最高优先级)
- **100-499**: 核心功能插件 (中等优先级)
- **500-999**: 用户自定义插件 (普通优先级)
- **1000+**: 自定义优先级 (最低优先级)

### 3.2 执行规则

1. **数值越小，优先级越高**: 1 < 2 < 3 < ... < 999
2. **同优先级按注册顺序**: 先注册的先执行
3. **跨阶段优先级独立**: 每个阶段独立排序
4. **动态调整支持**: 运行时可修改优先级

## 4. 插件数据管道

### 4.1 PluginContext 结构

插件间通过PluginContext进行数据传递：

```typescript
interface PluginContext {
  // 基础数据
  requestData: RequestRecord;
  responseData: ResponseRecord;
  webSocketData: WebSocketMessage;
  
  // 管道数据 - 插件间传递
  pipelineData: Record<string, any>;
  metadata: Record<string, any>;
  
  // 执行信息
  stage: string;
  priority: number;
  timestamp: Date;
  pluginChain: string[];
  
  // 控制信号
  skip: boolean;         // 跳过后续插件
  abort: boolean;        // 中止执行
  modified: boolean;     // 数据是否被修改
  
  // 错误处理
  errors: string[];
  warnings: string[];
}
```

## 5. 插件开发指南

### 5.1 插件模块范围配置

插件可以指定作用的模块范围：

```typescript
interface PluginMetadata {
  name: string;
  version: string;
  scopes: PluginScope[];  // 插件作用范围
  priority: number;
}

enum PluginScope {
  Proxy = "proxy",        // 代理模块
  Replay = "replay",      // 重放模块
  Scanner = "scanner"     // 扫描模块
}
```

### 5.2 Go插件示例

```go
package main

import "github.com/yourorg/proxy-tool/pkg/plugin"

type DataCleanerPlugin struct{}

func (p *DataCleanerPlugin) Name() string { return "data-cleaner" }
func (p *DataCleanerPlugin) Version() string { return "1.0.0" }
func (p *DataCleanerPlugin) Priority() int { return 50 }
func (p *DataCleanerPlugin) SupportedStages() []string { 
    return []string{"pre-display", "pre-send"} 
}

func (p *DataCleanerPlugin) Execute(ctx *plugin.Context) error {
    if ctx.Stage == "pre-display" {
        // 脱敏处理
        ctx.RequestData.Headers["Authorization"] = "***"
        ctx.Modified = true
    }
    return nil
}

func (p *DataCleanerPlugin) GetScopes() []string {
    return []string{"proxy", "scanner"}  // 只在代理和扫描模块中生效
}

var Plugin DataCleanerPlugin
```

### 5.3 TypeScript插件示例

```typescript
// plugin.ts
interface PluginContext {
    stage: string;
    requestData: {
        url: string;
        method: string;
        headers: Record<string, string>;
        body: string;
    };
    responseData?: {
        statusCode: number;
        headers: Record<string, string>;
        body: string;
    };
    metadata: Record<string, any>;
    pipelineData: Record<string, any>;
    modified: boolean;
    errors: string[];
}

interface Plugin {
    name: string;
    version: string;
    priority: number;
    supportedStages: string[];
    scopes: string[];
    execute(ctx: PluginContext): Promise<void> | void;
}

const plugin: Plugin = {
    name: "sql-detector",
    version: "1.0.0",
    priority: 200,
    supportedStages: ["on-display"],
    scopes: ["proxy", "scanner"],  // 只在代理和扫描模块中生效
    
    execute(ctx: PluginContext): void {
        if (ctx.requestData.body.includes("SELECT")) {
            ctx.metadata.highlight = "sql-detected";
            ctx.pipelineData.riskLevel = "medium";
            ctx.modified = true;
        }
    }
};

export default plugin;
```

### 5.4 Python3插件示例

```python
# plugin.py
import json
from typing import Dict, List, Any

class HTTPHeaderAnalyzer:
    def __init__(self):
        self.name = "http-header-analyzer"
        self.version = "1.0.0"
        self.priority = 300
        self.supported_stages = ["pre-display", "post-send"]
        self.scopes = ["proxy", "replay"]  # 只在代理和重放模块中生效
    
    def execute(self, ctx: Dict[str, Any]) -> None:
        """执行插件逻辑"""
        if ctx["stage"] == "pre-display":
            # 分析HTTP头部
            headers = ctx["requestData"]["headers"]
            
            # 检测可疑头部
            suspicious_headers = []
            for header_name in headers.keys():
                if header_name.lower() in ["x-forwarded-for", "x-real-ip"]:
                    suspicious_headers.append(header_name)
            
            if suspicious_headers:
                ctx["metadata"]["suspicious_headers"] = suspicious_headers
                ctx["pipelineData"]["risk_level"] = "low"
            
            ctx["modified"] = True
        
        elif ctx["stage"] == "post-send":
            # 记录响应头分析
            response_headers = ctx["responseData"]["headers"]
            security_headers = []
            
            for header in ["content-security-policy", "x-frame-options", "x-xss-protection"]:
                if header in response_headers:
                    security_headers.append(header)
            
            ctx["pipelineData"]["security_headers_count"] = len(security_headers)

# 插件入口点
plugin_instance = HTTPHeaderAnalyzer()

def get_plugin():
    return plugin_instance
```

### 5.5 Kotlin插件示例

```kotlin
// Plugin.kt
import com.proxy.plugin.PluginInterface
import com.proxy.plugin.PluginContext
import kotlinx.serialization.json.*

class PayloadInjectorPlugin : PluginInterface {
    override val name: String = "payload-injector"
    override val version: String = "1.0.0"
    override val priority: Int = 150
    override val supportedStages: List<String> = listOf("pre-send")
    override val scopes: List<String> = listOf("replay", "scanner")  // 只在重放和扫描模块中生效
    
    override fun execute(ctx: PluginContext): Result<Unit> {
        return try {
            when (ctx.stage) {
                "pre-send" -> {
                    // SQL注入载荷注入
                    val originalBody = ctx.requestData.body
                    val injectedPayloads = generateSQLInjectionPayloads()
                    
                    // 在管道数据中传递载荷
                    ctx.pipelineData["injected_payloads"] = injectedPayloads
                    ctx.pipelineData["original_body"] = originalBody
                    
                    // 随机选择一个载荷进行注入
                    val selectedPayload = injectedPayloads.random()
                    ctx.requestData.body = injectPayload(originalBody, selectedPayload)
                    
                    ctx.modified = true
                    ctx.metadata["injection_type"] = "sql"
                    ctx.metadata["payload_used"] = selectedPayload
                }
            }
            Result.success(Unit)
        } catch (e: Exception) {
            ctx.errors.add(e.message ?: "Unknown error")
            Result.failure(e)
        }
    }
    
    private fun generateSQLInjectionPayloads(): List<String> {
        return listOf(
            "' OR 1=1 --",
            "' UNION SELECT null, version() --", 
            "'; DROP TABLE users; --",
            "' AND (SELECT COUNT(*) FROM information_schema.tables) > 0 --"
        )
    }
    
    private fun injectPayload(originalBody: String, payload: String): String {
        // 简单的参数注入逻辑
        return originalBody.replace("=", "=$payload")
    }
}
```

## 6. 插件配置说明

### 6.1 后端配置

```yaml
plugin:
  enable: true
  plugin_dir: "./plugins"
  max_execution_time: "30s"
  enable_typescript: true
  sandbox_mode: true
```

### 6.2 插件元数据

```json
{
    "name": "my-plugin",
    "version": "1.0.0",
    "description": "Plugin description",
    "author": "Author Name",
    "priority": 100,
    "supported_stages": ["pre-display", "on-display"],
    "config_schema": {
        "type": "object",
        "properties": {
            "enable_logging": {"type": "boolean"}
        }
    }
}
```

## 7. 最佳实践

### 7.1 开发最佳实践

1. **错误处理**: 总是正确处理错误
2. **资源清理**: 及时释放资源
3. **配置验证**: 提供完整的配置验证
4. **文档完善**: 提供详细使用说明
5. **测试覆盖**: 编写充分的测试

### 7.2 性能最佳实践

1. **避免阻塞**: 不执行长时间阻塞操作
2. **内存管理**: 及时释放内存
3. **缓存利用**: 合理使用缓存
4. **批量处理**: 优化大数据处理

### 7.3 安全最佳实践

1. **输入验证**: 严格验证所有输入
2. **权限最小化**: 只申请必要权限
3. **敏感数据**: 避免泄露敏感信息
4. **依赖管理**: 定期更新安全补丁

## 8. 故障排除

### 8.1 常见问题

- **插件加载失败**: 检查插件格式和依赖
- **执行超时**: 调整max_execution_time配置
- **内存不足**: 优化插件内存使用
- **权限错误**: 检查沙箱权限配置

### 8.2 调试工具

- 插件验证器: 验证插件格式
- 性能分析器: 分析插件性能
- 调试模式: 详细执行日志
- 内存监控: 监控内存使用 