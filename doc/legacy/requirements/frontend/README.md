# 前端需求说明 - Electron + Vue3 + 自定义UI组件

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



## 技术栈概述

- **桌面应用框架**: Electron
- **前端框架**: Vue3 (Composition API)
- **UI组件库**: 自定义UI组件
- **构建工具**: Vite
- **包管理器**: Yarn
- **开发语言**: TypeScript (主要) + JavaScript (辅助)
- **状态管理**: Pinia
- **路由管理**: Vue Router

## 前端架构设计

### 整体架构
```
Electron 主进程
├── 窗口管理
├── 菜单管理
├── IPC 通信
└── 后端进程管理

Electron 渲染进程 (Vue3 应用)
├── 主应用入口
├── 路由系统
├── 状态管理
├── 组件系统
└── 服务通信层
```

### 目录结构设计
```
src/
├── main/                    # Electron 主进程
│   ├── index.ts            # 主进程入口
│   ├── window.ts           # 窗口管理
│   ├── menu.ts            # 菜单配置
│   ├── ipc.ts             # IPC 处理
│   └── backend.ts         # 后端进程管理
├── renderer/               # Electron 渲染进程
│   ├── main.ts            # Vue应用入口
│   ├── App.vue            # 根组件
│   ├── router/            # 路由配置
│   ├── stores/            # Pinia状态管理
│   ├── components/        # 通用组件
│   ├── views/             # 页面组件
│   ├── services/          # 服务层
│   ├── types/             # TypeScript类型定义
│   ├── utils/             # 工具函数
│   └── assets/            # 静态资源
└── shared/                # 共享代码
    ├── types.ts           # 共享类型定义
    └── constants.ts       # 常量定义
```

## 界面需求详细说明

### 1. 主窗口布局

#### 1.1 应用头部区域
- **功能**:
  - 应用标题和版本信息
  - 最小化、最大化、关闭按钮
  - 系统菜单栏集成

#### 1.2 工具栏区域
- **功能**:
  - 代理开关控制按钮
  - 代理端口设置
  - 清空请求历史按钮
  - 导入/导出会话按钮
  - 设置按钮
- **UI组件**: 自定义工具栏组件, 按钮组件, 数字输入组件

#### 1.3 侧边栏区域
- **功能**:
  - 会话管理面板
  - 过滤器配置面板
  - 安全测试工具面板
- **UI组件**: 自定义侧边栏组件, 树形组件, 面板组件

#### 1.4 主内容区域
- **布局**: 可调整大小的分割面板
- **上半部分**: 请求列表视图
- **下半部分**: 请求/响应详情视图
- **UI组件**: 自定义分割器组件

### 2. 请求列表视图

#### 2.1 列表表格
- **显示字段**:
  - ID (序号)
  - 时间戳
  - 方法 (GET/POST/等)
  - URL
  - 状态码
  - 响应时间
  - 大小
  - 类型 (HTTP/WebSocket)
- **功能**:
  - 支持列排序
  - 支持多选
  - 支持右键菜单操作
  - 支持颜色标记
- **UI组件**: 自定义数据表格组件

#### 2.2 过滤和搜索
- **过滤选项**:
  - URL关键字过滤
  - 状态码过滤
  - 请求方法过滤
  - 时间范围过滤
  - 自定义过滤规则
- **UI组件**: 自定义输入框组件, 下拉选择组件, 日历组件, 多选组件

### 3. 请求详情视图

#### 3.1 标签页布局
- **请求标签页**:
  - 请求行 (方法 + URL + 协议版本)
  - 请求头列表
  - 请求体内容 (支持多种格式展示)
- **响应标签页**:
  - 状态行 (协议版本 + 状态码 + 状态文本)
  - 响应头列表
  - 响应体内容 (支持多种格式展示)
- **WebSocket标签页**:
  - 连接信息
  - 消息列表 (发送/接收)
  - 消息内容详情
- **UI组件**: 自定义标签页组件

#### 3.2 内容编辑器
- **功能**:
  - 语法高亮 (JSON, XML, HTML, JavaScript等)
  - 代码格式化
  - 搜索和替换
  - 行号显示
- **实现方案**: 集成 Monaco Editor 或 CodeMirror

### 4. 重放功能界面

#### 4.1 重放配置面板
- **功能**:
  - 重放次数设置
  - 并发数设置
  - 延迟时间设置
  - 参数修改选项
- **UI组件**: 自定义数字输入组件, 滑块组件, 复选框组件

#### 4.2 重放结果展示
- **功能**:
  - 重放进度显示
  - 结果对比视图
  - 错误日志展示
- **UI组件**: 自定义进度条组件, 数据表格组件, 消息组件

### 5. 安全测试界面

#### 5.1 漏洞扫描面板
- **功能**:
  - 扫描类型选择 (SQL注入、XSS、CSRF等)
  - 扫描参数配置
  - 扫描进度显示
  - 扫描结果展示
- **UI组件**: 自定义Select按钮组件, 面板组件, 加载动画组件

#### 5.2 模糊测试面板
- **功能**:
  - 测试策略选择
  - 参数配置
  - 测试结果分析
- **UI组件**: 自定义下拉选择组件, 输入组合组件

### 6. 设置界面

#### 6.1 代理设置
- **功能**:
  - HTTP/HTTPS代理端口配置
  - WebSocket代理端口配置
  - SSL证书管理
  - 上游代理配置
- **UI组件**: 自定义数字输入组件, 文件上传组件, 数据表格组件

#### 6.2 界面设置
- **功能**:
  - 主题切换 (深色/浅色)
  - 字体大小调整
  - 语言切换
- **UI组件**: 自定义下拉选择组件, 滑块组件

#### 6.3 高级设置
- **功能**:
  - 日志级别配置
  - 性能优化选项
  - 插件管理
- **UI组件**: 自定义Select按钮组件, 开关组件

### 7. 项目管理界面

#### 7.1 项目工具栏
- **功能**:
  - 新建项目按钮
  - 打开项目按钮
  - 保存项目按钮
  - 项目信息显示
  - 最近项目列表
- **UI组件**: 自定义工具栏组件, 按钮组件, 下拉选择组件, 菜单组件

#### 7.2 项目向导
- **功能**:
  - 新建项目向导
  - 项目模板选择
  - 基础配置设置
  - 项目保存位置选择
- **UI组件**: 自定义对话框组件, 步骤组件, 输入框组件, 文件上传组件

#### 7.3 导入导出界面
- **功能**:
  - 文件格式选择 (.har, .pcap, .json等)
  - 导入选项配置
  - 导入进度显示
  - 导出格式和选项配置
- **UI组件**: 自定义文件上传组件, 下拉选择组件, 进度条组件, 复选框组件

#### 7.4 项目设置面板
- **功能**:
  - 项目元信息编辑
  - 项目标签管理
  - 数据清理和压缩
  - 项目统计信息
- **UI组件**: 自定义输入框组件, 标签群组件, 数据表格组件, 卡片组件

### 8. 插件管理界面

#### 8.1 插件列表面板
- **功能**:
  - 已安装插件列表
  - 插件状态显示 (启用/禁用)
  - 插件信息展示 (名称、版本、作者、描述、语言类型)
  - 插件优先级设置
  - 插件模块范围显示 (代理/重放/扫描)
  - 多语言插件类型标识 (Go/JS/Python3/Kotlin/WASM)
- **UI组件**: 自定义数据表格组件, 徽章组件, 数字输入组件, 标签组件

#### 8.2 插件配置面板
- **功能**:
  - 插件参数配置
  - 配置项验证
  - 配置保存和重置
  - 插件模块范围配置
  - 多语言插件特定配置 (Python虚拟环境、Kotlin classpath等)
- **UI组件**: 自定义动态表单组件, 面板组件, 多选组件

#### 8.3 插件安装面板
- **功能**:
  - 插件文件上传安装 (支持.go, .js, .py, .jar, .wasm)
  - 插件语言类型检测
  - 插件市场浏览
  - 插件依赖检查
  - 运行时环境验证 (Python3/JVM可用性)
  - 安装进度显示
- **UI组件**: 自定义文件上传组件, 进度条组件, 卡片组件, 消息组件

#### 8.4 插件执行链视图
- **功能**:
  - 插件执行流程可视化
  - 各阶段插件显示
  - 插件语言类型标识
  - 插件执行时间统计
  - 插件数据流追踪
  - 模块范围过滤视图
- **UI组件**: 自定义图表组件, 时间线组件, 图表组件, 可过滤树形组件

#### 8.5 插件开发工具
- **功能**:
  - 插件模板生成 (支持各语言)
  - 插件API文档查看
  - 插件调试工具
  - 插件测试沙箱
- **UI组件**: 自定义代码编辑器组件, 标签页组件, 控制台组件

## 状态管理需求

### 1. 应用状态 (App Store)
```typescript
interface AppState {
  isProxyRunning: boolean;
  proxyConfig: ProxyConfig;
  theme: 'light' | 'dark';
  language: string;
}
```

### 2. 请求数据状态 (Request Store)
```typescript
interface RequestState {
  requests: RequestRecord[];
  selectedRequest: RequestRecord | null;
  filters: FilterConfig;
  searchQuery: string;
}
```

### 3. 会话状态 (Session Store)
```typescript
interface SessionState {
  currentSession: Session;
  sessions: Session[];
  isRecording: boolean;
}
```

### 4. 项目状态 (Project Store)
```typescript
interface ProjectState {
  currentProject: Project | null;
  recentProjects: ProjectInfo[];
  projectSettings: ProjectSettings;
  unsavedChanges: boolean;
  autoSaveEnabled: boolean;
  // 定时备份功能 (新增)
  autoBackupEnabled: boolean;
  backupInterval: number; // 分钟
  lastBackupTime: Date | null;
  backupHistory: BackupRecord[];
}

interface Project {
  metadata: ProjectMetadata;
  config: ProjectConfig;
  httpData: HTTPDataCollection;
  wsData: WSDataCollection;
  replayHistory: ReplayRecord[];
  pluginStates: PluginStateMap;
}

interface ProjectMetadata {
  name: string;
  description: string;
  version: string;
  author: string;
  createdAt: Date;
  updatedAt: Date;
  tags: string[];
  filePath: string;
}
```

### 5. 插件状态 (Plugin Store)
```typescript
interface PluginState {
  installedPlugins: PluginInfo[];
  enabledPlugins: string[];
  pluginConfigs: Record<string, any>;
  pluginExecutionChain: PluginChainInfo[];
  pluginStatistics: PluginStatistics;
  // 多语言插件支持 (新增)
  runtimeStatus: PluginRuntimeStatus;
}

interface PluginInfo {
  name: string;
  version: string;
  author: string;
  description: string;
  priority: number;
  supportedStages: string[];
  isEnabled: boolean;
  // 新增字段
  language: 'go' | 'typescript' | 'python3' | 'kotlin' | 'wasm';
  scopes: ('proxy' | 'replay' | 'scanner')[];
  filePath: string;
  dependencies: string[];
}

interface PluginRuntimeStatus {
  typescript: { available: boolean; version: string; compilerVersion: string };
  python3: { available: boolean; version: string; virtualEnv?: string };
  kotlin: { available: boolean; jvmVersion: string; classpath: string[] };
  wasm: { available: boolean; version: string };
}

interface PluginChainInfo {
  stage: string;
  plugins: PluginExecutionInfo[];
}

interface PluginExecutionInfo {
  name: string;
  priority: number;
  executionTime: number;
  status: 'success' | 'error' | 'skipped';
  output: any;
}
```

## 组件设计需求

### 1. 通用组件

#### 1.1 RequestTable 组件
- **功能**: 请求列表展示
- **Props**: requests, selectedId, onSelect, onContext菜单组件
- **Events**: request-select, request-context-menu

#### 1.2 RequestDetail 组件
- **功能**: 请求详情展示和编辑
- **Props**: request, editable
- **Events**: request-update

#### 1.3 ProxyStatus 组件
- **功能**: 代理状态指示器
- **Props**: isRunning, port
- **Events**: toggle-proxy

### 2. 页面组件

#### 2.1 MainView 组件
- **功能**: 主界面布局
- **包含**: 请求列表、详情视图、工具栏

#### 2.2 SettingsView 组件
- **功能**: 设置界面
- **包含**: 各种配置面板

#### 2.3 SecurityTestView 组件
- **功能**: 安全测试界面
- **包含**: 漏洞扫描、模糊测试功能

## IPC 通信需求

### 1. 主进程 → 渲染进程
```typescript
// 代理状态变更通知
interface ProxyStatusEvent {
  type: 'proxy-status';
  payload: { isRunning: boolean; port: number; };
}

// 新请求数据通知
interface NewRequestEvent {
  type: 'new-request';
  payload: RequestRecord;
}
```

### 2. 渲染进程 → 主进程
```typescript
// 启动/停止代理命令
interface ProxyControlCommand {
  type: 'proxy-control';
  payload: { action: 'start' | 'stop'; config: ProxyConfig; };
}

// 重放请求命令
interface ReplayCommand {
  type: 'replay-request';
  payload: { request: RequestRecord; options: ReplayOptions; };
}
```

## 性能优化需求

### 1. 虚拟化列表
- 对于大量请求数据，使用虚拟滚动优化性能
- 实现方案: Vue Virtual Scroller

### 2. 数据分页
- 请求列表支持分页加载
- 默认页面大小: 100条记录

### 3. 内存管理
- 定期清理过期数据
- 限制内存中保存的请求数量上限

### 4. 懒加载
- 组件和路由懒加载
- 大文件内容延迟加载

## 用户体验需求

### 1. 响应式设计
- 支持窗口大小调整
- 组件自适应布局

### 2. 快捷键支持
- Ctrl+N: 新建会话
- Ctrl+O: 打开会话
- Ctrl+S: 保存会话
- F5: 刷新请求列表
- Delete: 删除选中请求

### 3. 拖拽支持
- 支持文件拖拽导入
- 支持面板大小拖拽调整

### 4. 国际化支持
- 中文/英文界面切换
- 多语言配置管理

## 测试需求

### 1. 单元测试
- 使用 Vitest 进行组件单元测试
- 覆盖率要求: >80%

### 2. E2E测试
- 使用 Playwright 进行端到端测试
- 覆盖主要用户操作流程

### 3. 性能测试
- 大数据量下的界面性能测试
- 内存泄漏检测 