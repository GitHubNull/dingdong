# 代理功能测试套件

> **历史资料（2026-10-26 归档）**：本目录的 Python 脚本针对迁移前的 Go REST/代理服务，不能直接用于 Rust/Tauri 版本。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发。

这个测试套件用于全面验证Goditing代理服务器的各项功能，包括HTTP代理、WebSocket实时推送等。

## 测试文件结构

```
tests/proxy_tests/
├── README.md                 # 本说明文件
├── run_tests.py             # 测试运行器（执行所有测试）
├── proxy_test_suite.py      # 代理功能主测试套件
├── websocket_test.py        # WebSocket功能测试
└── logs/                    # 测试日志目录
    ├── proxy_test_*.log     # 代理测试日志
    ├── websocket_test_*.log # WebSocket测试日志
    ├── test_runner_*.log    # 测试运行器日志
    ├── test_report_*.json   # 详细测试报告
    └── test_summary_*.json  # 总结报告
```

## 快速开始

### 1. 运行所有测试
```bash
cd tests/proxy_tests
python3 run_tests.py
```

### 2. 运行单个测试
```bash
# 运行代理功能测试
python3 proxy_test_suite.py

# 运行WebSocket测试
python3 websocket_test.py
```

## 测试内容

### 代理功能测试 (proxy_test_suite.py)

#### HTTP方法测试
- ✅ HTTP GET请求代理
- ✅ HTTP POST请求代理（JSON数据）
- ✅ HTTP PUT请求代理
- ✅ HTTP DELETE请求代理
- ✅ 表单数据POST请求代理

#### 数据格式测试
- ✅ 自定义HTTP头代理
- ✅ 大负载数据代理（100KB+）
- ✅ 不同Content-Type处理

#### 性能和并发测试
- ✅ 并发请求测试（5个并发线程）
- ✅ 高频率请求测试（20个请求，0.1秒间隔）
- ✅ 性能指标收集

#### 错误场景测试
- ✅ 无效域名处理
- ✅ 超时请求处理
- ✅ 错误恢复机制

#### 代理捕获验证
- ✅ 请求捕获完整性验证
- ✅ 请求方法统计
- ✅ 请求头保留验证

### WebSocket功能测试 (websocket_test.py)

#### 连接测试
- ✅ WebSocket握手协议验证
- ✅ 连接建立和维持
- ✅ 连接超时处理

#### 实时推送测试
- ✅ 新请求实时推送
- ✅ 响应数据实时推送
- ✅ 代理状态变更推送

#### 消息格式验证
- ✅ JSON消息格式验证
- ✅ 消息类型识别
- ✅ 数据完整性检查

## 测试结果解读

### 成功标准
- **代理功能**: 90%以上的请求成功代理并正确捕获
- **WebSocket**: 能够建立连接并接收实时推送消息
- **性能**: 并发请求成功率 > 90%，平均响应时间 < 2秒
- **错误处理**: 正确处理无效请求和超时场景

### 日志查看
```bash
# 查看最新的测试日志
tail -f logs/proxy_test_*.log

# 查看WebSocket测试日志
tail -f logs/websocket_test_*.log

# 查看测试总结
cat logs/test_summary_*.json | jq .summary
```

### 报告分析
测试报告包含以下信息：
- 总测试数量和成功率
- 每个测试用例的详细结果
- 性能指标（响应时间、并发处理能力）
- 错误详情和原因分析
- WebSocket消息捕获记录

## 故障排除

### 常见问题

1. **代理未启动**
   ```
   错误: 代理服务器连接失败
   解决: 确保后端服务运行在端口8889，代理服务运行在端口8888
   ```

2. **WebSocket连接失败**
   ```
   错误: WebSocket握手失败
   解决: 检查后端WebSocket端点 /api/v1/ws 是否可访问
   ```

3. **测试超时**
   ```
   错误: 请求超时
   解决: 检查网络连接，确保测试目标URL可访问
   ```

4. **权限问题**
   ```
   错误: 无法创建日志文件
   解决: 确保当前用户有写入权限
   ```

### 调试模式
添加环境变量启用调试模式：
```bash
export PROXY_TEST_DEBUG=1
python3 run_tests.py
```

## 测试覆盖率

### 已覆盖功能
- ✅ HTTP/HTTPS代理基本功能
- ✅ 多种HTTP方法支持
- ✅ 请求/响应数据捕获
- ✅ WebSocket实时推送
- ✅ 并发处理能力
- ✅ 错误处理机制

### 待补充测试
- 🔄 HTTPS证书验证
- 🔄 代理认证
- 🔄 长连接处理
- 🔄 大文件传输
- 🔄 压缩数据处理

## 贡献指南

### 添加新测试
1. 在相应的测试文件中添加新的测试方法
2. 确保测试方法包含适当的日志记录
3. 更新本README文档

### 测试最佳实践
- 每个测试应该是独立的
- 使用有意义的测试名称
- 包含详细的错误信息
- 记录性能指标
- 清理测试产生的数据

## 技术细节

### 依赖说明
本测试套件仅使用Python标准库，无需安装额外依赖：
- `urllib.request` - HTTP请求
- `socket` - WebSocket连接
- `threading` - 并发测试
- `json` - 数据处理
- `logging` - 日志记录

### 环境要求
- Python 3.8+
- 网络连接（访问httpbin.org）
- 运行中的Goditing后端服务

### 配置说明
测试配置可在各测试文件的`__init__`方法中修改：
```python
self.proxy_host = 'localhost'    # 代理服务器地址
self.proxy_port = 8888           # 代理服务器端口
self.api_host = 'localhost'      # API服务器地址
self.api_port = 8889             # API服务器端口
```