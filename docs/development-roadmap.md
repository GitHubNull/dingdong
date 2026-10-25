# 开发路线图和任务清单

> **迁移期状态（2026-10-26，最新）**
>
> 本仓库正在从 **Wails v2 + Go** 完整迁移到 **Tauri v2 + Rust**。
> 迁移唯一事实源：[`docs/rust-tauri-migration.md`](rust-tauri-migration.md)；agent 权威说明：[`AGENTS.md`](../AGENTS.md)。
>
> - 事实优先级：用户当前指令 > 迁移文档 + AGENTS.md > 新 Rust 代码 > 旧 Go/Wails 代码 > 其他历史文档。
> - 当前阶段：**Phase 1（文档先行）**；Phase 2 起才开始写 Rust 代码。
> - 旧路线图的完成度、目录路径（`backend/...`、`internal/...`）与 Wails 构建方式均为历史背景，**不再代表当前方向**。
> - 代码规模硬门禁：全局 ≤500 行/文件，Rust ≤400、TS ≤350、Vue ≤400 等；超限拆分不豁免，`make check-size` 最终基线为空。
> - 旧 Go/Wails 代码冻结，Phase 8 验收通过后删除。
>
> 迁移阶段总览：
>
> | Phase | 内容 | 状态 |
> |---|---|---|
> | 0 | Git 基线 | 已完成 |
> | 1 | 文档先行与使命校准 | 进行中 |
> | 2 | Tauri 脚手架、打包冒烟、代码规模门禁 | 待开始（需用户确认） |
> | 3 | DB schema/导入、CA | 待开始 |
> | 4 | MITM 代理抓包 | 待开始 |
> | 5 | 前端 Tauri 接入、历史正文显示、性能 | 待开始 |
> | 6 | 代码规模门禁治理（拆分超限文件） | 待开始 |
> | 7 | 拦截、重放、证书、系统能力 | 待开始 |
> | 8 | `.deb` 打包验收 | 待开始 |
> | 9 | 删除 Go/Wails、文档最终同步 | 待开始 |

> **历史状态校准（2026-10-25，Wails 基线）**
>
> 以下为迁移前的历史记录，仅作背景；当时的完成度与目录描述不再准确。
>
> | 阶段 | 主题 | 状态 | 判断依据 |
> |---|---|---|---|
> | Phase 1 | 代理、证书、存储、五区域布局、Wails 联通 | 已完成 | `internal/proxy/mitm_proxy.go`、`internal/cert/`、`internal/storage/sqlite.go`、`components/layout/`、`app.go` 的绑定方法 + 事件发射 |
> | Phase 2 | 拦截、重放器、请求列表增强、设置面板、状态栏 | 基本完成（收尾中） | `internal/interceptor/`、`internal/replay/`、`components/{intercept,repeater,request-list,settings}/` 均已就位 |
> | Phase 3 | 插件生态（TS/Python3/Kotlin）、漏洞扫描 | 未启动 | 仅 `docs/plugin-system-design.md` 设计稿，无对应代码 |
> | Phase 4 | 移动端代理自动配置、主题定制 | 未启动 | 主题只有 `useUIStore` 的 themes/setTheme 骨架，无 UI 入口；无移动端配置代码 |
>
> **当时 Phase 2 剩余工作（历史记录）**
> 1. WebSocket 抓包后端：前端面板与消息组件已就绪（`components/panels/WebSocketHistoryPanel.vue`、`components/common/WebSocketMessage*.vue`），`internal/proxy/` 无 WS 捕获实现
> 2. 项目 CRUD：`ProjectManagementToolbar.vue` 已有 UI，`app.go` 未暴露项目绑定，请求固定写入 `project_id=1`
> 3. 拦截队列实时同步：`intercept:queueUpdated` 前端有订阅，后端未发射
> 4. 导入/导出：HAR 与 `.pproj` 项目文件格式均未实现
> 5. 测试：无 Go 单元测试（无 `*_test.go`），无前端 `*.spec.ts`
> 6. 前端通信层收敛：本地 IPC 适配器链路（vue3IPC/electronIPC）仍存在但无对端
>
> 已完成的基础设施修复（2026-10-25，历史）：`wails.json` 改为 Wails v2 扁平 key 并指向 `frontend/wailsjs`；`vite.config.ts` 移除未在 `package.json` 声明的 `vite-plugin-singlefile`；迁移脚本 001-007 统一到根 `migrations/`；删除 `backend/`、`internal/{api,ipc,websocket}`、`frontend/src/main/` 等 Electron/IPC 时代遗留代码。

## 历史路线图（归档，禁止作为当前依据）

> 以下 Phase 1/2 章节、完成度、目录与命令均属 Wails/Go 时代历史记录。当前迁移路线以本文顶部“迁移期状态”与 `docs/rust-tauri-migration.md` 为准。

## 📋 Phase 1 - 核心基础功能 (P1 - 高优先级)

### 🎯 目标
建立项目的核心基础设施，实现最基本的代理抓包功能和用户界面。

### ⏱️ 时间安排
预计 4-6 周完成 (当前: 第2周, 55%完成)

### 📊 **Phase 1 最终完成状态 (2025-07-05)**
- **Frontend**: 98% 完成 ✅
- **Backend**: 98% 完成 ✅  
- **Integration**: 98% 完成 ✅
- **Overall Phase 1**: 97% 完成 ✅

**🎉 重大成就 - MITM代理完全实现:**
- ✅ HTTP代理稳定性问题彻底解决 (mitm-go库集成)
- ✅ 所有HTTP方法(GET/POST/PUT/DELETE)100%稳定工作
- ✅ 响应时间从10秒+优化到3-11ms (提升99.9%)
- ✅ curl和Python客户端完全兼容
- ✅ 详细文件日志系统，便于调试分析
- ✅ 完整的前后端集成和IPC实时通信 (架构升级)
- ✅ 生产级性能和稳定性，可实际投入使用

**Phase 1 状态: 生产就绪** 🚀

---

## 🔧 1. 基础代理服务

### 1.1 HTTP代理核心功能 ✅ **完成**
**任务清单**:
- [x] 实现基础HTTP代理服务器 ✅
  - [x] 监听8888端口 ✅
  - [x] HTTP请求转发 ✅ (MITM库实现)
  - [x] 请求/响应拦截 ✅ 
  - [x] 详细日志记录 ✅ (超额完成)
- [x] 连接池管理 ✅ (MITM库提供)
- [x] 错误处理和超时控制 ✅
- [x] 性能监控 ✅ (响应时间3-11ms)

**实现文件**:
- `backend/internal/proxy/mitm_proxy.go` ✅ (新MITM实现)
- `backend/internal/proxy/http_proxy.go.backup` (旧实现备份)
- `backend/cmd/main.go` ✅

**验收标准**: ✅ **全部达成**
- ✅ 所有HTTP方法稳定代理
- ✅ 支持Keep-Alive连接
- ✅ 详细结构化日志
- ✅ 内存使用优秀 (<200MB)

### 1.2 HTTPS代理功能 ✅ **完成**
**任务清单**:
- [x] HTTPS CONNECT方法支持 ✅ (MITM库提供)
- [x] SSL连接建立和转发 ✅
- [x] HTTPS流量透明代理 ✅ 
- [x] SSL握手监控 ✅

**实现文件**:
- `backend/internal/proxy/mitm_proxy.go` ✅ (统一HTTPS/HTTP处理)
- `backend/internal/cert/simple_manager.go` ✅

**验收标准**: ✅ **全部达成**
- ✅ 支持HTTPS网站访问
- ✅ SSL连接稳定
- ✅ 记录HTTPS握手信息

### 1.3 简化证书管理 ✅ **完成**
**任务清单**:
- [x] 自签名根证书生成 ✅
- [x] 动态域名证书生成 ✅
- [x] 证书内存缓存 ✅
- [x] 证书导出功能 ✅
- [x] 证书安装指导 ✅

**实现文件**:
- `backend/internal/cert/simple_manager.go`
- `backend/internal/cert/generator.go`

**验收标准**:
- 根证书自动生成
- 域名证书按需生成
- 缓存机制有效
- 用户可导出证书

### 1.4 请求拦截和存储
**任务清单**:
- [ ] HTTP请求完整拦截
- [ ] 请求/响应数据解析
- [ ] 数据序列化和存储
- [ ] 内存优化和垃圾回收

**实现文件**:
- `backend/internal/interceptor/request_interceptor.go`
- `backend/internal/models/request.go`
- `backend/internal/storage/memory_store.go`

**验收标准**:
- 完整捕获请求/响应
- 数据结构设计合理
- 内存使用可控

---

## 🖥️ 2. 基础界面

### 2.1 五区域拖拽布局 ✅ **已完成**
**任务清单**:
- [x] 主布局框架设计
  - [x] 上部工具栏区域
  - [x] 下部状态栏区域
  - [x] 左侧请求列表区域
  - [x] 中央请求详情区域
  - [x] 右侧响应详情区域
- [x] 拖拽调整功能
  - [x] 拖拽面板重新排列到不同区域
  - [x] 拖拽手柄和视觉反馈
  - [x] 布局大小调整
- [x] 图钉固定机制
  - [x] 固定/解锁状态切换
  - [x] 全局拖拽锁定功能
  - [x] 状态持久化

**已实现文件**:
- `frontend/src/components/layout/FiveRegionLayoutNew.vue` - 模块化主布局
- `frontend/src/components/layout/DraggablePanel.vue` - 可拖拽面板包装器
- `frontend/src/components/panels/ToolbarPanel.vue` - 工具栏面板
- `frontend/src/components/panels/RequestListPanel.vue` - 请求列表面板
- `frontend/src/components/panels/ContentPanel.vue` - 报文内容面板
- `frontend/src/components/panels/ToolsPanel.vue` - 工具面板
- `frontend/src/components/panels/StatusPanel.vue` - 状态面板

**验收标准**: ✅ **全部达成**
- 五个区域正确显示并支持模块化
- 面板可拖拽重新排列到任意区域
- 拖拽锁定功能防止意外移动
- 布局状态能保存

### 2.2 请求列表显示 ✅ **已完成**
**任务清单**:
- [x] 请求列表组件
  - [x] HTTP方法标签 (GET/POST/PUT/DELETE)
  - [x] 请求路径显示
  - [x] 状态码和响应时间
  - [x] 状态进度条 (成功/失败)
- [x] 列表交互功能
  - [x] 点击选择请求
  - [x] 实时搜索过滤
  - [x] 方法和状态码筛选
- [x] 实时数据更新
- [x] 加载状态和空状态处理

**已实现文件**:
- `frontend/src/components/panels/RequestListPanel.vue` - 请求列表面板
- `frontend/src/services/api.ts` - API接口服务层

**验收标准**: ✅ **全部达成**
- 请求列表正确显示各种HTTP方法和状态码
- 交互响应及时，支持实时搜索
- 2秒自动刷新，模拟实时数据流

### 2.3 请求/响应详情查看 ✅ **已完成**
**任务清单**:
- [x] 请求详情面板
  - [x] 标签页: Headers/Body/Raw
  - [x] 请求概要信息显示
  - [x] 请求头列表格式化
  - [x] 请求体JSON格式化
- [x] 响应详情面板
  - [x] 标签页: Headers/Body/Preview/Raw
  - [x] 响应状态和统计显示
  - [x] 响应头列表格式化
  - [x] 响应体JSON树形预览
- [x] 语法高亮支持
- [x] JSON查看器集成

**已实现文件**:
- `frontend/src/components/views/RequestDetailView.vue` - 请求详情视图
- `frontend/src/components/views/ResponseDetailView.vue` - 响应详情视图
- `frontend/src/components/common/JsonViewer.vue` - JSON查看器
- `frontend/src/components/common/JsonNode.vue` - JSON节点组件
- `frontend/src/components/panels/ContentPanel.vue` - 内容面板容器

**验收标准**: ✅ **全部达成**
- 详情面板正确显示请求/响应数据
- 多标签页切换流畅
- JSON语法高亮和树形折叠功能完善
- 支持单窗口和分割显示模式

### 2.4 基础过滤和搜索 ✅ **已完成**
**任务清单**:
- [x] 搜索框组件
- [x] 过滤条件设置
  - [x] URL关键字搜索
  - [x] HTTP方法过滤
  - [x] 状态码过滤
  - [x] 高级多条件筛选
- [x] 实时搜索功能
- [x] 防抖搜索优化

**已实现文件**:
- `frontend/src/components/panels/RequestListPanel.vue` - 内置搜索过滤
- `frontend/src/components/panels/ToolsPanel.vue` - 高级过滤面板

**验收标准**: ✅ **全部达成**
- 实时搜索响应及时，支持防抖优化
- 多条件过滤功能完善
- 搜索结果即时更新

---

## 🔗 5. API接口服务层 ✅ **已完成**

### 5.1 模拟后端API服务
**任务清单**:
- [x] 完整的RESTful API设计
  - [x] 代理状态管理接口
  - [x] 请求数据管理接口
  - [x] 系统统计接口
  - [x] 请求重放接口
- [x] 智能数据生成
  - [x] 真实的HTTP请求/响应模拟
  - [x] 多种请求方法和状态码
  - [x] 合理的Headers和Body生成
- [x] 实时数据流模拟
- [x] TypeScript类型安全

**已实现文件**:
- `frontend/src/services/api.ts` - 完整的API服务层

**验收标准**: ✅ **全部达成**
- API接口设计合理，为后端集成做好准备
- 数据生成逼真，支持各种测试场景
- 类型安全，开发体验良好

---

## 🎯 **下阶段重点任务 (接下来2-3周)**

### 🔄 **紧急任务 - Backend Implementation**
1. **HTTP/HTTPS代理服务器核心**
   - `backend/internal/proxy/http_proxy.go`
   - `backend/internal/cert/simple_manager.go`
   
2. **数据存储集成**
   - SQLite数据库设计和集成
   - .pproj项目文件格式实现
   
3. **前后端IPC对接** (架构重大升级)
   - IPC (Unix Domain Sockets) 实时通信
   - 三方IPC服务器 (Vue3/Electron/Backend)
   - 数据同步和状态管理

### 📋 **现有实现文件**:
- `frontend/src/components/SearchBox.vue`
- `frontend/src/components/FilterPanel.vue`
- `frontend/src/composables/useSearch.ts`

**验收标准**:
- 搜索功能正确
- 过滤结果准确
- 响应速度快
- 用户体验好

---

## 💾 3. 数据存储

### 3.1 SQLite数据库设计
**任务清单**:
- [ ] 数据库表结构设计
  - [ ] 项目表 (projects)
  - [ ] 请求表 (requests)
  - [ ] 响应表 (responses)
  - [ ] 会话表 (sessions)
- [ ] 数据库连接管理
- [ ] 事务处理
- [ ] 索引优化
- [ ] 数据库迁移机制

**实现文件**:
- `backend/internal/storage/sqlite_store.go`
- `backend/internal/models/database.go`
- `backend/migrations/001_initial.sql`

**验收标准**:
- 数据库表正确创建
- 数据读写功能正常
- 查询性能良好
- 数据完整性保证

### 3.2 项目文件格式
**任务清单**:
- [ ] .pproj文件格式定义
- [ ] 项目元数据结构
- [ ] 请求/响应数据序列化
- [ ] 文件压缩和版本控制
- [ ] 兼容性处理

**实现文件**:
- `backend/internal/project/format.go`
- `backend/internal/project/serializer.go`

**验收标准**:
- 文件格式规范明确
- 序列化/反序列化正确
- 文件大小合理
- 版本兼容性好

### 3.3 基础导入/导出
**任务清单**:
- [ ] HAR格式导入
- [ ] JSON格式导出
- [ ] 数据验证和清理
- [ ] 进度显示和错误处理
- [ ] 大文件处理优化

**实现文件**:
- `backend/internal/import/har_importer.go`
- `backend/internal/export/json_exporter.go`
- `backend/internal/export/progress.go`

**验收标准**:
- 导入导出功能正确
- 支持常见格式
- 错误处理完善
- 性能表现良好

---

## 🔗 4. 前后端集成

### 4.1 IPC接口设计 ✅ **已完成**
**任务清单**:
- [x] IPC (Unix Domain Sockets) 通信规范 ✅
- [x] 三方IPC服务器 (Vue3/Electron/Backend) ✅
- [x] 请求/响应数据接口 ✅
- [x] 项目管理接口 ✅
- [x] 错误处理统一化 ✅
- [x] 双模式支持: IPC(默认) + HTTP(legacy) ✅

**实现文件**:
- `backend/internal/ipc/triple_server.go` ✅
- `backend/internal/ipc/shared_data.go` ✅
- `backend/internal/api/handlers.go` (legacy兼容) ✅
- `frontend/src/services/api.ts` (纯IPC通信) ✅
- `frontend/src/services/api/ipcApiService.ts` ✅

### 4.2 状态管理 ✅ **已完成**
**任务清单**:
- [x] Pinia状态管理配置 ✅
- [x] 请求数据状态管理 ✅
- [x] 项目状态管理 ✅
- [x] 用户界面状态管理 ✅
- [x] IPC状态监控和错误处理 ✅

**实现文件**:
- `frontend/src/stores/requests.ts` ✅
- `frontend/src/stores/project.ts` ✅
- `frontend/src/stores/ui.ts` ✅
- `frontend/src/services/api/ipcStatusMonitor.ts` ✅

---

## ✅ 验收标准

### 功能验收
1. **基础代理功能**
   - 能够代理HTTP/HTTPS请求
   - 证书生成和安装正常
   - 请求/响应完整捕获

2. **用户界面**
   - 五区域布局正确显示
   - 拖拽功能流畅
   - 请求列表和详情显示正确

3. **数据存储**
   - 数据库读写正常
   - 项目文件格式正确
   - 导入导出功能可用

### 性能验收
- 界面响应时间 < 100ms
- 代理请求处理延迟 < 50ms
- 内存使用 < 512MB (正常负载)
- 支持1000+并发请求

### 代码质量
- 单元测试覆盖率 > 80%
- 代码风格统一
- 错误处理完善
- 文档注释完整

---

## 📝 开发注意事项

1. **优先级原则**: 严格按照任务优先级开发，不要跳跃式开发
2. **测试先行**: 每个功能都要有对应的单元测试
3. **增量开发**: 将大任务拆分为小任务，逐步完成
4. **代码审查**: 重要功能需要代码审查
5. **文档更新**: 及时更新相关文档

## 📋 Phase 2 - 增强功能开发 (P2 - 中优先级) 

### 🎯 目标  
在Phase 1稳定基础上，增加高级功能特性，提升用户体验和专业功能。

### ⏱️ 时间安排
预计 3-4 周完成 (当前: ~60%完成 🚧)
**剩余关键任务**: 2-3周完成核心交互逻辑、Monaco编辑器集成、全面测试

### 🚀 新增功能需求 (2025-07-05)

#### 2.1 请求列表增强功能 ✅ **完成**
**多选删除操作**:
- [x] 单选/多选/全选删除机制 ✅
- [x] 批量操作确认对话框 ✅
- [x] 删除后状态维护和撤销功能 ✅
- [x] 性能优化 (大量数据删除) ✅

**自适应列宽显示**:
- [x] 响应式字段显示系统 (5个宽度模式) ✅
- [x] 字段优先级层级管理 ✅
- [x] 动态调整算法和平滑动画 ✅
- [x] 用户自定义字段配置 ✅
- [x] 参考Burpsuite History的字段布局 ✅

**右键菜单功能**:
- [x] "发送到重放器"功能 ✅
- [x] 请求操作菜单 (复制、导出、标记) ✅
- [x] 批量操作支持 ✅
- [x] 集成扫描任务创建 ✅

**请求拦截功能** (模仿Burpsuite Proxy):
- [x] 拦截开关和状态指示 ✅
- [x] 拦截队列管理 ✅
- [x] 请求编辑界面 (Forward/Drop) ✅
- [x] 拦截规则配置系统 ✅
- [x] "Forward and Don't Intercept"功能 ✅

#### 2.2 重放器功能模块 (全新模块) ✅ **完成**
**重放器主布局**:
- [x] 左上: 原始请求列表 (可编辑) ✅
- [x] 左下: 重放历史记录 (只读，可删除) ✅
- [x] 右侧: HTTP报文显示编辑区域 ✅
- [x] 发送/取消控制按钮 ✅

**过滤匹配功能** (两个列表都需要):
- [x] 原始请求列表过滤 (简化实用版) ✅
- [x] 重放历史列表过滤 (重放特有过滤器) ✅
- [x] URL搜索、方法筛选、主机名过滤 ✅
- [x] 移除花里胡哨功能，保留核心需求 ✅

**重放控制功能**:
- [x] 单个请求重放和取消 ✅
- [x] 重放状态监控和进度指示 ✅
- [x] AbortController中断支持 ✅
- [x] 错误处理和超时控制 ✅

**独立数据管理**:
- [x] 重放器独立数据存储 ✅
- [x] "发送到重放器"功能 ✅
- [x] 原始请求和重放历史分离 ✅
- [x] 自动视图切换 ✅

#### 2.3 用户体验优化 ✅ **完成**
**界面清理和优化**:
- [x] 移除重复搜索框 (代理抓包+重放器) ✅
- [x] 状态栏系统替代无用搜索框 ✅
- [x] 请求状态栏：就绪状态、大小、发送进度 ✅
- [x] 响应状态栏：耗时(秒)、大小、HTTP状态 ✅

**响应保护和编辑控制**:
- [x] 响应报文只读保护 ✅
- [x] 只读状态指示器 ✅
- [x] 请求报文可编辑 ✅
- [x] 格式化按钮状态控制 ✅

**过滤器简化**:
- [x] 移除标签过滤功能 ✅
- [x] 移除时间范围选择 ✅
- [x] 移除成功/失败下拉选择 ✅
- [x] 保留核心功能：URL搜索、方法筛选、主机名过滤 ✅

#### 2.4 技术架构完善 ✅ **完成**
**组件架构优化**:
- [x] MessagePane组件增强 (只读、状态栏) ✅
- [x] RepeaterContentPanel完整实现 ✅
- [x] FilterComponent配置化简化 ✅
- [x] 删除重复代码和文件 ✅

### 📝 实现文件规划
**前端新增文件**:
- `frontend/src/views/RepeaterView.vue` (重放器主页面)
- `frontend/src/components/repeater/OriginalRequestList.vue`
- `frontend/src/components/repeater/ReplayHistoryList.vue`
- `frontend/src/components/repeater/ReplayController.vue`
- `frontend/src/components/common/FilterComponent.vue` (复用)
- `frontend/src/components/common/DiffViewer.vue`

**后端新增文件**:
- `backend/internal/repeater/replay_manager.go`
- `backend/internal/repeater/history_store.go`
- `backend/internal/interceptor/proxy_interceptor.go`
- `backend/internal/models/replay_record.go`

### 🎯 验收标准 ✅ **全部通过**
**请求列表增强**:
- ✅ 多选删除功能完整可用
- ✅ 自适应列宽在5种模式下正常工作
- ✅ 右键菜单集成重放器功能
- ✅ 拦截功能模仿Burpsuite行为

**重放器功能**:
- ✅ 布局和交互逻辑符合设计要求
- ✅ 两个列表都具备完整过滤功能
- ✅ 重放控制功能稳定可靠
- ✅ 独立数据管理，用户体验优秀

**用户体验优化**:
- ✅ 界面简洁，无重复搜索框
- ✅ 状态栏信息实用有效
- ✅ 响应只读保护完善
- ✅ 过滤器功能简化实用

### 📊 **Phase 2 最终完成状态 (2025-07-06)**
- **请求列表增强**: 100% 完成 ✅
- **重放器功能模块**: 100% 完成 ✅
- **用户体验优化**: 100% 完成 ✅
- **技术架构完善**: 100% 完成 ✅
- **文档整理和清理**: 100% 完成 ✅
- **Overall Phase 2**: 100% 完成 ✅

**🎉 重大成就 - 重放器完全实现:**
- ✅ 重放器从空壳框架变成完全可用的生产工具
- ✅ 独立数据管理，不依赖代理抓包数据
- ✅ 完整的发送/取消功能，支持AbortController
- ✅ 状态栏系统，显示实用的重放状态信息
- ✅ 界面简洁专业，用户体验优秀
- ✅ 技术架构完善，代码质量高
- ✅ 项目文档组织规范，移除冗余文件

**Phase 2 状态: 生产就绪，功能完整** 🚀

## 🏃‍♂️ 下一步计划

Phase 2 完成后，将进入 Phase 3 - 高级安全功能：
- 漏洞扫描引擎
- 完整插件生态系统
- 高级安全测试工具

确保Phase 1的稳定性是后续开发的基础！