# 需求说明书总览

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



本目录包含HTTP(S)+WebSocket代理抓包重放安全测试工具的完整需求说明文档。

## 📋 文档结构

### 总体需求
- [overall-requirements.md](overall-requirements.md) - 项目整体需求和架构设计

### 前端需求
- [frontend/](frontend/) - 前端相关需求说明
  - [README.md](frontend/README.md) - 前端需求总览
  - [ui-requirements.md](frontend/ui-requirements.md) - 用户界面需求
  - [plugin-store-requirements.md](frontend/plugin-store-requirements.md) - 插件商店需求
  - [shortcut-requirements.md](frontend/shortcut-requirements.md) - 快捷键配置需求
  - [theme-customization-requirements.md](frontend/theme-customization-requirements.md) - 主题定制需求
  - [component-requirements.md](frontend/component-requirements.md) - 组件设计需求
  - [state-requirements.md](frontend/state-requirements.md) - 状态管理需求

### 后端需求
- [backend/](backend/) - 后端相关需求说明
  - [README.md](backend/README.md) - 后端需求总览
  - [proxy-requirements.md](backend/proxy-requirements.md) - 代理服务需求
  - [api-requirements.md](backend/api-requirements.md) - API服务需求
  - [storage-requirements.md](backend/storage-requirements.md) - 数据存储需求
  - [security-requirements.md](backend/security-requirements.md) - 安全测试需求

### 系统设计
- [plugin-system-design.md](../plugin-system-design.md) - 插件系统设计
- [project-management-design.md](../project-management-design.md) - 项目管理系统设计

### 配置说明
- [config-update.md](../config-update.md) - 统一配置更新 (包含插件多语言支持和定时备份)

## 🎯 核心功能模块

### 1. 代理服务 (Proxy Service)
- HTTP/HTTPS透明代理
- WebSocket消息拦截
- SSL证书自动管理
- 流量实时捕获和存储

### 2. 项目管理 (Project Management)
- 项目文件格式 (.pproj)
- 多格式导入导出 (.har, .pcap, .json等)
- 自动保存和定时备份
- 项目模板系统

### 3. 插件系统 (Plugin System)
- 支持4种插件语言：Go、TypeScript、Python3、Kotlin
- 6个执行阶段：Pre-Display, On-Display, Post-Display, Pre-Send, On-Send, Post-Send
- 插件优先级管理和数据管道
- 模块范围管理：代理、重放、扫描
- 插件商店：在线插件仓库、可配置服务端、自动更新
- 插件管理：安装、卸载、版本控制、依赖管理

### 4. 安全测试 (Security Testing)
- 漏洞扫描：SQL注入、XSS、CSRF等
- 模糊测试：边界值、异常字符、格式错误
- 请求重放：单个/批量重放、参数修改
- 结果分析和报告生成

### 5. 用户界面 (User Interface)
- Electron + Vue3 + 自定义UI组件技术栈
- 现代化响应式界面设计
- 实时数据展示和交互
- 多主题和国际化支持
- 快捷键系统：全局和上下文快捷键、冲突检测、自定义配置
- 插件商店界面：插件浏览、搜索、安装管理
- 主题定制系统：可视化主题编辑器、颜色字体定制、语法高亮配置

## 📊 技术架构

### 前端技术栈
- **框架**: Electron + Vue3 (Composition API)
- **UI组件**: 自定义UI组件
- **构建工具**: Vite
- **开发语言**: TypeScript
- **状态管理**: Pinia
- **路由管理**: Vue Router

### 后端技术栈
- **开发语言**: Golang 1.21+
- **HTTP框架**: Gin + net/http
- **WebSocket**: gorilla/websocket
- **数据存储**: SQLite + Memory
- **配置管理**: viper
- **日志系统**: logrus/zap

### 插件运行时
- **Go插件**: 原生编译插件
- **TypeScript插件**: TypeScript编译器 + V8引擎
- **Python3插件**: Python3解释器 + 虚拟环境
- **Kotlin插件**: JVM运行时 + Kotlin编译器

## 🤖 Claude Code 开发指南

### 开发环境要求
- **Go**: 1.21+ (后端开发)
- **Node.js**: 18.0+ (前端开发)
- **Yarn**: 1.22+ (包管理器)
- **Git**: 版本控制

### 开发命令速查
```bash
# 后端开发
cd backend && go run cmd/main.go          # 启动后端服务
cd backend && go test ./...               # 运行测试
cd backend && go build -o bin/proxy cmd/main.go  # 构建

# 前端开发  
cd frontend && yarn dev                   # 启动开发服务器
cd frontend && yarn build                 # 构建生产版本
cd frontend && yarn test                  # 运行测试

# 项目管理
git status && git diff                    # 检查代码变更
make lint                                 # 代码检查
make test                                 # 运行所有测试
```

### Claude Code 开发最佳实践
1. **总是先阅读相关需求文档** - 确保理解功能目标
2. **遵循现有代码风格** - 查看已有文件学习代码规范
3. **编写单元测试** - 每个核心功能都需要测试覆盖
4. **使用描述性的提交信息** - 清晰描述变更内容
5. **增量开发** - 将大任务拆分为小步骤逐一实现

### 调试和故障排除
- **代理服务无法启动**: 检查端口8888是否被占用
- **前端连接失败**: 确认后端服务已启动
- **测试失败**: 运行 `go mod tidy` 和 `yarn install` 更新依赖
- **构建错误**: 检查Go和Node.js版本是否符合要求

## 🚀 开发优先级和里程碑

### **Phase 1 - 核心基础功能** (P1 - 高优先级, 4-6周)
1. **基础代理服务**
   - HTTP/HTTPS代理核心功能
   - 请求拦截和转发
   - 简化的证书管理 (自签名根证书)

2. **基础界面**
   - 五区域拖拽布局 (上下中左右)
   - 请求列表显示
   - 请求/响应详情查看
   - 基础的过滤和搜索

3. **数据存储**
   - SQLite数据库设计
   - 项目文件格式 (.pproj)
   - 基础的导入/导出功能

### **Phase 2 - 增强功能** (P2 - 中优先级, 3-4周)
1. **重放和测试**
   - 请求重放功能
   - 基础的安全测试工具
   - 简单的漏洞扫描

2. **插件系统基础**
   - Go语言插件支持
   - 基础的插件管理界面
   - 简单的插件沙箱

3. **用户体验优化**
   - 快捷键配置
   - 更好的错误处理
   - 基础的帮助文档

### **Phase 3 - 高级功能** (P3 - 低优先级, 3-4周)
1. **完整插件生态**
   - TypeScript/Python3/Kotlin插件支持
   - 插件商店功能
   - 高级插件沙箱机制

2. **高级安全功能**
   - 完整的漏洞扫描引擎
   - 模糊测试功能
   - 安全报告生成

### **Phase 4 - 锦上添花功能** (P4 - 最低优先级, 2-3周)
1. **手机自动配置代理功能**
2. **高级数据分析**
3. **企业级功能**
4. **主题定制系统**
5. **其他美化和便民功能**

## 📝 阅读指南

1. **新手开发者**: 建议先阅读 `overall-requirements.md` 了解项目整体架构
2. **前端开发者**: 重点关注 `frontend/` 目录下的需求文档
3. **后端开发者**: 重点关注 `backend/` 目录下的需求文档
4. **插件开发者**: 重点阅读 `plugin-system-design.md`
5. **项目管理者**: 重点阅读 `project-management-design.md`

## ⚠️ 重要说明

- 所有需求文档基于最新的技术栈和架构设计
- 插件系统支持Go、TypeScript、Python3、Kotlin四种语言
- 代理服务统一使用8888端口
- 项目文件格式为.pproj，支持多种格式导入导出
- 详细的配置说明请参考配置更新文档 