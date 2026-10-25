# 前端用户界面需求说明

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



## 🚨 CRITICAL: 图标系统强制要求

### 强制性RemixIcon规范
- **REQUIRED**: 所有前端组件必须使用 `@remixicon/vue` 图标
- **FORBIDDEN**: 禁止使用FontAwesome、Material Icons或任何其他图标库
- **IMPLEMENTATION**: 使用 `src/utils/iconUtils.ts` 进行图标管理和转换
- **COMPLIANCE**: 所有新组件必须通过RemixIcon合规检查

### 图标使用示例
```vue
<!-- ✅ 正确：使用RemixIcon组件 -->
<template>
  <RiSearchLine class="w-5 h-5" />
  <RiAddLine @click="handleAdd" />
  <RiMoreLine class="cursor-pointer" />
</template>

<script setup>
import { RiSearchLine, RiAddLine, RiMoreLine } from '@remixicon/vue'
</script>

<!-- ❌ 禁止：其他图标库 -->
<i class="fas fa-search"></i>
<MaterialIcon>search</MaterialIcon>
```

## 1. 主窗口布局设计

### 1.1 应用头部区域
**标题栏设计**:
- 应用标题: "野狼 HTTP代理抓包工具"
- 窗口控制按钮 (最小化、最大化、关闭)
- 系统菜单栏集成
- 状态指示器显示

**技术要求**:
- 使用Electron原生窗口控件
- 支持自定义标题栏样式
- 响应式布局适配

### 1.2 工具栏区域
**左侧按钮组**:
- "代理服务" 蓝色主按钮 - 代理服务管理入口
- 刷新按钮 (圆形图标) - 刷新请求列表

**右侧按钮组**:
- "启动代理" 蓝色按钮 - 启动/停止代理服务
- "导入代理" 红色按钮 - 导入代理配置或数据
- "端口" 按钮 - 端口配置
- "退出" 按钮 - 退出应用
- 端口显示器 "8080" - 当前代理端口状态

**设计要求**:
- 按钮使用统一的圆角矩形设计
- 主要操作使用蓝色，危险操作使用红色
- 端口显示器使用数字标识当前状态
- 支持按钮状态切换和禁用状态

**UI组件**:
- 自定义工具栏组件
- 自定义按钮组件
- 自定义徽章组件 (端口显示)
- 自定义下拉按钮组件

### 1.3 底部状态栏区域
**状态信息面板**:
- "状态信息" 标题和展开/折叠控制
- 实时流量统计显示
- 代理服务状态指示
- 错误和警告信息展示
- 连接数和活跃会话统计

**流量统计显示**:
- 请求总数统计
- 数据传输量统计 (上行/下行)
- 响应时间统计
- 错误率统计

**设计要求**:
- 可折叠的底部面板设计
- 关键信息高亮显示
- 实时数据更新
- 紧凑的信息布局

**UI组件**:
- 自定义面板组件 (可折叠)
- 自定义标签组件 (统计标签)
- 自定义进度条组件 (流量指示)
- 自定义徽章组件 (状态指示器)

### 1.4 主内容区域 - 五区域布局设计
**核心布局结构**:
- 五区域自由布局 (上下中左右) (基于设计截图 docs/img/ui_design/main_view_v2.png)
- 上部区域: 工具栏和操作区
- 下部区域: 状态信息和日志区
- 左侧区域: "请求列表" 区域 (~20%)
- 中央区域: "请求" 详情展示区域 (~40%)  
- 右侧区域: "响应" 详情展示区域 (~40%)

**拖拽控制系统**:
- 所有5个区域都支持边界拖拽调整大小
- 每个面板标题栏包含图钉图标 (📌) - 固定/解锁切换按钮
- 固定状态 (图钉按下): 锁定面板大小，禁止拖拽调整
- 解锁状态 (图钉松开): 允许拖拽调整面板边界
- 防止误操作的保护机制

**面板标题栏设计**:
- 每个面板标题栏统一包含:
  - 面板名称 (如 "请求列表")
  - 图钉固定按钮 (📌) - 固定/解锁拖拽状态
  - 展开/折叠按钮 (▼/▲)
  - 最小化/最大化按钮 (可选)

**左侧请求列表区域**:
- 面板标题: "请求列表" + 图钉按钮 + 展开/折叠按钮
- API接口树形结构显示:
  - 路径显示: /users, /auth/login, /shares/1, /orders/2
  - HTTP方法标识: GET, POST, PUT, DELETE
  - 状态码标识: 200, 500等
  - 状态条显示: 绿色(成功), 红色(失败)
- 底部搜索框: "搜索请求内容..."
- 支持接口选择和右键操作
- 可拖拽调整宽度 (解锁状态下)

**中央请求详情区域**:
- 面板标题包含图钉固定按钮
- 标签页结构: "请求" (选中), "路径", "查询", "十六进制"
- 请求信息详细展示:
  - 请求行: GET /users HTTP/1.1
  - Host头: api.example.com
  - User-Agent信息
  - Authorization Bearer token
- 工具栏图标: 复制、编辑、设置等操作
- 语法高亮和格式化支持
- 可拖拽调整宽度和高度 (解锁状态下)

**右侧响应详情区域**:  
- 面板标题包含图钉固定按钮
- 标签页结构: "响应" (选中), "网络", "时间", "十六进制", "美化"
- 状态指示器: "200 OK" 绿色标识, "1.7ms" 响应时间
- 响应信息展示:
  - 状态行: HTTP/1.1 200 OK
  - Content-Type: application/json
  - JSON响应内容格式化显示
- 工具栏图标: 复制、导出、美化等操作
- 底部搜索框: "搜索响应内容..."
- 可拖拽调整宽度 (解锁状态下)

**拖拽交互设计**:
- 固定状态 (图钉按下): 鼠标悬停边界无拖拽光标，禁用拖拽
- 解锁状态 (图钉松开): 鼠标悬停边界显示调整光标，允许拖拽
- 拖拽过程中显示半透明辅助线
- 支持最小/最大尺寸限制
- 拖拽结束后自动保存布局配置

**UI组件**:
- 自定义五区域拖拽布局组件
- 自定义按钮组件 (图钉按钮)
- 自定义树形组件 (左侧请求树)
- 自定义标签页组件 (中央和右侧标签页)
- 自定义输入框组件 (搜索框)
- 自定义标签组件 (状态标识)
- 自定义进度条组件 (状态条)

## 2. 请求列表视图设计 (左侧面板)

### 2.1 请求列表结构
**面板标题区域**:
- "请求列表" 标题文字
- 展开/折叠控制按钮 (向下箭头图标)
- 面板状态指示器

**请求项显示**:
- 请求方法标签: GET(绿色), POST(蓝色), PUT(橙色), DELETE(红色)
- 请求路径: /users, /auth/login, /shares/1, /orders/2
- 状态码: 200, 500等
- 状态进度条:
  - 绿色条: 表示成功响应 (200系列)
  - 红色条: 表示错误响应 (400/500系列)
  - 进度条长度可能表示响应时间或数据大小

**详细示例项目**:
1. **GET /users** - 200状态, 绿色进度条
2. **POST /auth/login** - 200状态, 绿色进度条  
3. **PUT /shares/1** - 200状态, 绿色进度条
4. **DELETE /orders/2** - 500状态, 红色进度条

**搜索功能**:
- 底部搜索框: "搜索请求内容..."
- 支持请求路径、方法、状态码搜索
- 实时过滤显示结果

**交互功能**:
- 点击选择请求项
- 右键上下文菜单
- 拖拽排序功能
- 多选支持

**UI组件**:
- 自定义面板组件 (可折叠面板)
- 自定义标签组件 (方法标签)
- 自定义进度条组件 (状态条)
- 自定义输入框组件 (搜索框)
- 自定义虚拟滚动组件 (大量数据优化)

### 2.2 增强功能 - 多选删除操作
**选择机制**:
- 单击选择单个请求项
- Ctrl+单击实现多选
- Shift+单击实现范围选择
- 全选/反选快捷操作 (Ctrl+A / Ctrl+Shift+A)
- 选择状态视觉反馈 (高亮背景、选中标记)

**删除操作**:
- 右键菜单"删除选中项"选项
- 批量删除确认对话框
- 删除进度指示器 (大量数据删除时)
- 删除后自动调整选择状态
- 撤销删除功能 (可选)

**全选功能**:
- 请求列表头部全选复选框
- 快捷键支持 (Ctrl+A)
- 全选状态指示器
- 部分选择的半选状态显示

**UI组件**:
- 自定义复选框组件
- 自定义确认对话框组件
- 自定义进度条组件
- 自定义消息提示组件

### 2.3 自适应列宽显示系统
**响应式字段显示**:
- **最小宽度模式** (< 300px): 仅显示方法、路径片段、状态码
- **紧凑宽度模式** (300-500px): 添加显示完整路径、响应时间
- **标准宽度模式** (500-700px): 添加显示主机名、请求大小、响应大小
- **扩展宽度模式** (700-900px): 添加显示User-Agent、Content-Type
- **完整宽度模式** (> 900px): 显示所有字段 (参考Burpsuite History字段)

**字段优先级层级**:
1. **核心字段** (最优先): 方法、路径、状态码
2. **重要字段**: 主机名、响应时间、请求/响应大小  
3. **有用字段**: User-Agent、Content-Type、Referer
4. **详细字段**: Cookie、Authorization、Accept-*
5. **辅助字段**: 连接信息、编码信息、缓存头

**动态调整机制**:
- 实时监听面板宽度变化
- 平滑的字段显示/隐藏动画
- 列宽自动分配算法
- 字段截断和省略号处理
- 鼠标悬停显示完整信息

**字段配置**:
- 用户可自定义字段显示优先级
- 字段显示/隐藏开关
- 列宽手动调整功能
- 列顺序拖拽重排
- 配置导入/导出功能

**UI组件**:
- 自定义数据表格组件
- 自定义列头组件
- 自定义工具提示组件
- 自定义拖拽排序组件

### 2.4 右键菜单功能
**发送到重放器**:
- "发送到重放器"菜单项
- 支持单个请求发送
- 支持多个请求批量发送
- 发送成功提示反馈
- 重放器标签页自动打开和切换

**请求操作菜单**:
- 复制请求 (Copy Request)
- 复制请求URL (Copy URL)
- 复制为cURL命令 (Copy as cURL)
- 导出请求 (Export Request)
- 标记/取消标记请求 (Mark/Unmark)
- 添加注释 (Add Comment)

**批量操作菜单**:
- 发送选中项到重放器
- 批量导出选中项
- 批量删除选中项
- 批量标记选中项
- 创建扫描任务 (基于选中项)

**UI组件**:
- 自定义右键菜单组件
- 自定义菜单项组件
- 自定义图标组件
- 自定义分隔线组件

### 2.5 请求拦截功能
**拦截控制面板**:
- 拦截开关按钮 (On/Off状态切换)
- 拦截状态指示器 (绿色=关闭, 红色=开启)
- 当前拦截请求计数器
- 拦截规则配置入口

**拦截队列显示**:
- 等待处理的拦截请求列表
- 请求基本信息预览 (方法、URL、时间)
- 队列长度限制和清理机制
- 拦截队列优先级排序

**拦截操作界面**:
- 请求详情编辑器 (可修改任何部分)
- "Forward" 按钮 (放行请求)
- "Drop" 按钮 (丢弃请求)
- "Forward and Don't Intercept" (放行并不再拦截此类请求)
- 请求修改历史记录

**拦截规则配置**:
- URL模式匹配规则 (支持正则表达式)
- HTTP方法过滤
- 内容类型过滤
- 主机名白名单/黑名单
- 文件扩展名过滤规则

**UI组件**:
- 自定义开关组件
- 自定义编辑器组件 (Monaco Editor)
- 自定义按钮组件
- 自定义规则配置组件
- 自定义队列列表组件

### 2.2 过滤和搜索功能
**快速过滤器**:
- URL关键字搜索
- 状态码快速过滤
- HTTP方法选择器
- 时间范围选择器

**高级过滤器**:
- 正则表达式匹配
- 多条件组合过滤
- 请求头过滤
- 响应大小范围
- 响应时间范围

**搜索功能**:
- 全文搜索 (URL、头部、内容)
- 高亮搜索结果
- 搜索历史记录
- 搜索结果导航

**UI组件**:
- 自定义输入框组件
- 自定义下拉选择组件
- 自定义日历组件
- 自定义多选组件
- 自定义自动完成组件

### 2.3 数据可视化
**统计图表**:
- 请求方法分布饼图
- 状态码分布柱状图
- 响应时间趋势线图
- 数据大小分布图

**实时监控**:
- 实时请求数量显示
- 当前代理状态指示
- 网络流量实时图表

**UI组件**:
- 自定义图表组件
- 自定义进度条组件
- 自定义旋钮组件

## 3. 请求详情视图设计 (中央面板)

### 3.1 标签页布局
**标签页设计**:
- "请求" 标签页 (当前选中状态)
- "路径" 标签页 
- "查询" 标签页
- "十六进制" 标签页

**"请求"标签页内容**:
- 工具栏图标: 复制、编辑、设置等操作按钮
- 请求行展示: `GET /users HTTP/1.1`
- 请求头详细列表:
  - `Host: api.example.com`
  - `User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36...`
  - `Accept: application/json`
  - `Authorization: Bearer eyJhbGciOiJIUzI1NiI1...` (token显示)
- 编号行显示 (1, 2, 3, 4, 5...)
- 支持内容选择和复制

**"路径"标签页**:
- URL路径解析
- 路径参数显示
- RESTful参数解析
- 路径模板匹配

**"查询"标签页**:
- 查询参数键值对展示
- URL解码显示
- 参数编辑功能
- 参数添加/删除操作

**"十六进制"标签页**:
- 原始请求数据的十六进制显示
- 十六进制和ASCII对照显示
- 数据偏移地址
- 二进制数据查看

**工具栏功能**:
- 复制按钮 - 复制请求内容
- 编辑按钮 - 编辑请求参数
- 设置按钮 - 请求设置选项
- 其他快捷操作图标

**UI组件**:
- 自定义标签页组件
- 自定义工具栏组件 (顶部工具栏)
- 自定义按钮组件 (工具栏按钮)
- 自定义代码展示组件
- 自定义十六进制查看器

## 4. 响应详情视图设计 (右侧面板)

### 4.1 状态指示器
**响应状态显示**:
- 状态码标签: "GET" 方法标识
- 路径显示: "/users"
- 状态指示: "200 OK" (绿色标识)
- 响应时间: "1.7ms"
- 工具栏操作图标

### 4.2 标签页布局
**标签页设计**:
- "响应" 标签页 (当前选中状态)
- "网络" 标签页
- "时间" 标签页  
- "十六进制" 标签页
- "美化" 标签页

**"响应"标签页内容**:
- 响应状态行: `HTTP/1.1 200 OK`
- 响应头信息:
  - `Content-Type: application/json`
  - `Cache-Control: no-cache`
  - `Server: nginx/1.18.0`
- JSON响应体格式化显示:
  ```json
  [
    {
      "id": 1,
      "name": "Alice Smith",
      "email": "alice@example.com"
    },
    {
      "id": 2,
      "name": "Bob Johnson", 
      "email": "bob@example.com"
    }
  ]
  ```
- 行号显示和代码高亮
- 底部搜索框: "搜索响应内容..."

**"网络"标签页**:
- 网络连接详细信息
- DNS解析时间
- TCP连接时间
- SSL握手时间
- 网络延迟分析

**"时间"标签页**:
- 请求时间线图表
- 各阶段耗时统计
- 性能分析数据
- 瓶颈识别

**"十六进制"标签页**:
- 原始响应数据十六进制显示
- ASCII字符对照
- 数据偏移地址
- 二进制数据分析

**"美化"标签页**:
- 响应内容格式化美化
- 语法高亮增强
- 代码折叠功能
- 导出美化后内容

**工具栏功能**:
- 复制响应内容
- 导出响应数据
- 美化/压缩切换
- 其他操作选项

**UI组件**:
- 自定义标签页组件
- 自定义标签组件 (状态标签)
- 自定义工具栏组件 (工具栏)
- 自定义输入框组件 (搜索框)
- Monaco Editor (JSON编辑器)
- 自定义十六进制查看器
- 自定义图表组件 (时间图表)

### 3.2 请求内容编辑器 (中央面板)
**代码编辑器功能**:
- 语法高亮支持
  - JSON
  - XML
  - HTML
  - CSS
  - JavaScript
  - Python
  - SQL
- 代码格式化 (美化)
- 代码折叠
- 行号显示
- 搜索和替换
- 撤销/重做操作
- 代码片段提示

**编辑器配置**:
- 字体大小调整
- 主题切换 (浅色/深色)
- 自动换行设置
- Tab大小配置

**集成方案**:
- Monaco Editor (推荐)
- CodeMirror (备选)

### 4.2 响应内容查看器 (右侧面板)
**内容渲染器功能**:
- 多种格式内容渲染
  - HTML预览渲染
  - JSON格式化展示
  - XML结构化展示
  - 图片和媒体预览
  - PDF文档预览
- 语法高亮显示
- 内容搜索和过滤
- 数据导出功能

**性能监控显示**:
- 响应时间分析
- 网络延迟图表
- 数据传输统计
- 错误率监控

### 3.3 请求数据修改功能 (中央面板)
**请求修改**:
- URL编辑
- 请求方法修改
- 请求头添加/删除/修改
- 请求体编辑
- 查询参数编辑

**实时预览**:
- 修改内容实时预览
- 语法错误提示
- 数据有效性验证

## 5. 项目管理界面设计

### 5.1 项目工具栏
**项目操作按钮**:
- 新建项目 (Ctrl+N)
- 打开项目 (Ctrl+O)
- 保存项目 (Ctrl+S)
- 另存为项目
- 项目设置

**数据操作按钮**:
- 导入数据
  - HAR格式导入
  - PCAP文件导入
  - JSON数据导入
- 导出数据
  - HAR格式导出
  - JSON格式导出
  - CSV格式导出

**UI组件**:
- 自定义工具栏组件
- 自定义分割按钮组件
- 自定义菜单组件

### 5.2 项目创建向导
**向导步骤**:
1. 基本信息设置
   - 项目名称
   - 项目描述
   - 作者信息
   - 项目标签
2. 模板选择
   - Web应用安全测试模板
   - API接口测试模板
   - 移动应用测试模板
   - 自定义模板
3. 配置设置
   - 代理端口配置
   - 过滤器预设
   - 插件选择
4. 保存位置
   - 文件路径选择
   - 自动保存设置

**UI组件**:
- 自定义对话框组件
- 自定义步骤组件
- 自定义输入框组件
- 自定义文本域组件
- 自定义文件上传组件

### 5.3 项目信息面板
**项目元数据**:
- 项目名称和描述编辑
- 创建时间和更新时间
- 作者信息
- 项目版本
- 文件大小和路径

**项目统计**:
- HTTP请求总数
- WebSocket连接数
- 数据总大小
- 测试结果统计
- 插件执行统计

**项目标签**:
- 标签添加/删除
- 标签颜色设置
- 标签搜索过滤

**UI组件**:
- 自定义卡片组件
- 自定义标签群组件
- 自定义颜色选择器组件
- 自定义图表组件

## 6. 重放器功能界面设计 (新增模块)

### 6.1 重放器主布局
**布局结构**:
- **左上区域**: 原始请求列表 (可编辑请求模板)
- **左下区域**: 重放历史记录列表 (只读，可删除)  
- **右侧区域**: HTTP报文显示和编辑区域
- **底部工具栏**: 重放控制按钮和配置选项

**左上 - 原始请求列表**:
- 从请求列表右键发送过来的请求
- 用户手动创建的请求模板
- 支持请求编辑 (URL、方法、头、体)
- 请求项重命名和注释功能
- 请求模板导入/导出功能
- 拖拽排序支持

**左下 - 重放历史记录**:
- 显示每次重放的执行记录
- 包含时间戳、状态码、响应时间
- 支持多选删除和清空全部
- 右键菜单"发送到原始请求列表"
- 历史记录导出功能
- 按时间/状态/响应时间排序

### 6.2 过滤匹配功能 (原始请求列表)
**和代理拦截页面相同的过滤功能**:
- **URL关键字搜索**: 支持正则表达式和通配符
- **HTTP方法过滤**: 多选下拉 (GET/POST/PUT/DELETE等)
- **状态码范围过滤**: 成功(2xx)/重定向(3xx)/错误(4xx/5xx)
- **主机名过滤**: 域名匹配和IP地址过滤
- **时间范围过滤**: 日期时间选择器
- **请求大小过滤**: 文件大小范围选择
- **Content-Type过滤**: MIME类型选择

**高级过滤器**:
- **请求头匹配**: 自定义头字段名称和值
- **请求体内容搜索**: 全文搜索支持
- **User-Agent过滤**: 浏览器类型识别
- **Referer过滤**: 来源页面匹配
- **Cookie存在性过滤**: 有无Cookie的请求
- **Authorization过滤**: 认证方式匹配

**过滤器组合**:
- 多条件AND/OR逻辑组合
- 过滤条件保存和加载
- 快速过滤器预设 (常用过滤组合)
- 过滤结果计数显示
- 过滤历史记录

### 6.3 过滤匹配功能 (重放历史列表)
**和代理拦截页面相同的过滤功能**:
- **执行时间过滤**: 重放执行的时间范围
- **状态码过滤**: 重放结果的状态码
- **响应时间过滤**: 延迟时间范围选择
- **成功/失败状态过滤**: 重放结果状态
- **重放次数过滤**: 单次/批量重放区分
- **原始请求关联过滤**: 基于源请求ID过滤

**重放特有过滤器**:
- **重放方式过滤**: 单个/批量/并发重放
- **修改状态过滤**: 原始/已修改请求
- **错误类型过滤**: 网络错误/超时/服务器错误
- **响应变化过滤**: 与原始响应有差异的记录
- **重放配置过滤**: 按重放参数配置分组

**统计和分析过滤**:
- **性能指标过滤**: 响应时间阈值
- **成功率过滤**: 按成功率范围
- **并发级别过滤**: 按并发数分组
- **重试情况过滤**: 重试成功/失败记录

### 6.4 交互逻辑设计
**请求选择联动**:
- 点击左上原始请求 → 自动切换到对应的历史记录
- 点击左下历史记录 → 右侧显示该次重放的完整报文
- 自动定位到第一个历史记录项
- 历史记录为空时右侧显示原始请求

**过滤器联动**:
- 原始请求列表过滤 → 自动过滤对应的历史记录
- 历史记录过滤 → 高亮显示相关的原始请求
- 跨列表搜索支持
- 过滤状态同步显示

**编辑功能**:
- 只有左上原始请求支持编辑
- 左下历史记录为只读状态
- 编辑器支持语法高亮和自动补全
- 实时语法验证和错误提示
- 支持导入cURL命令转换为请求

### 6.5 重放配置面板
**基本配置**:
- 重放类型选择
  - 单个请求重放
  - 批量请求重放
  - 序列化重放
- 重放次数设置 (1-1000次)
- 并发数控制 (1-50线程)
- 请求间延迟设置 (0-60秒)

**高级配置**:
- 请求修改选项
  - 请求头修改 (动态变量支持)
  - 请求体修改 (参数化支持)
  - URL参数修改
- 超时设置 (5-300秒)
- 重试配置 (0-5次)
- 失败处理策略 (继续/停止)

**实时监控**:
- 重放进度条显示
- 实时状态显示
- 成功/失败计数
- 平均响应时间统计
- 吞吐量监控

### 6.6 重放结果展示
**结果对比视图**:
- 原始响应 vs 重放响应对比
- 差异高亮显示 (文本diff)
- 状态码变化提示
- 响应时间对比图表
- 响应体大小对比

**结果统计**:
- 重放成功率统计
- 响应时间分布图
- 状态码分布统计
- 错误分类统计
- 性能指标趋势

**错误日志**:
- 错误详情展示
- 错误堆栈跟踪
- 网络错误分析
- 日志导出功能
- 错误过滤和搜索

### 6.7 UI组件清单
**左侧面板组件**:
- 自定义分割面板组件 (上下分割)
- 自定义请求列表组件 (带过滤功能)
- 自定义历史记录组件 (带过滤功能)
- 自定义过滤器组件 (复用代理拦截页面的过滤器)
- 自定义右键菜单组件
- 自定义拖拽排序组件

**右侧编辑器组件**:
- Monaco Editor 集成
- 自定义HTTP报文编辑器
- 自定义差异对比组件
- 自定义语法验证组件

**工具栏和控制组件**:
- 自定义数字输入组件
- 自定义滑块组件
- 自定义复选框组件
- 自定义下拉选择组件
- 自定义进度条组件

**结果展示组件**:
- 自定义数据表格组件
- 自定义图表组件 (Chart.js)
- 自定义消息组件
- 自定义统计卡片组件

## 7. 安全测试界面设计
- 请求修改选项
  - 请求头修改
  - 请求体修改
  - URL参数修改
- 超时设置
- 重试配置
- 失败处理策略

**UI组件**:
- 自定义数字输入组件
- 自定义滑块组件
- 自定义复选框组件
- 自定义下拉选择组件

### 6.2 重放结果展示
**进度监控**:
- 重放进度条
- 实时状态显示
- 成功/失败计数
- 平均响应时间

**结果对比**:
- 原始响应vs重放响应
- 差异高亮显示
- 状态码变化提示
- 响应时间对比

**错误日志**:
- 错误详情展示
- 错误分类统计
- 日志导出功能

**UI组件**:
- 自定义进度条组件
- 自定义数据表格组件
- 自定义消息组件
- 自定义差异对比组件

## 7. 安全测试界面设计

### 7.1 漏洞扫描面板
**扫描类型选择**:
- SQL注入检测
- XSS漏洞扫描
- CSRF漏洞检测
- 路径遍历检测
- 文件包含检测
- 命令注入检测

**扫描配置**:
- 目标URL选择
- 扫描深度设置
- 载荷库选择
- 并发线程数
- 扫描超时设置

**结果展示**:
- 漏洞风险等级
- 漏洞详细描述
- 修复建议
- 证明过程(PoC)

**UI组件**:
- 自定义选择按钮组件
- 自定义面板组件
- 自定义加载动画组件
- 自定义数据表格组件
- 自定义标签组件

### 7.2 模糊测试面板
**测试策略**:
- 边界值测试
- 异常字符注入
- 格式错误测试
- 长度溢出测试
- 编码绕过测试

**参数配置**:
- 目标参数选择
- 载荷生成规则
- 测试轮次设置
- 响应分析规则

**结果分析**:
- 异常响应识别
- 错误模式分析
- 性能影响评估
- 安全风险评估

**UI组件**:
- 自定义下拉选择组件
- 自定义输入组合组件
- 自定义图表组件
- 自定义时间线组件

## 8. 插件商店界面设计

### 8.1 插件商店主界面
**商店布局**:
- 左侧分类导航栏
- 顶部搜索和过滤工具栏
- 中心插件列表展示区域
- 右侧插件详情面板

**插件浏览功能**:
- 插件列表视图 (列表/网格模式)
- 插件搜索功能 (名称、描述、标签)
- 插件分类筛选 (安全测试、数据处理、UI增强等)
- 插件排序 (下载量、评分、更新时间)
- 分页加载 (支持无限滚动)

**UI组件**:
- 自定义数据视图组件
- 自定义输入框组件
- 自定义下拉选择组件
- 自定义分页组件

### 8.2 插件详情页面
**基本信息**:
- 插件名称和版本
- 开发者信息
- 插件描述和功能说明
- 支持的语言类型 (Go/TypeScript/Python3/Kotlin)
- 插件大小和下载量
- 更新时间和版本历史

**功能展示**:
- 插件截图和演示
- 使用说明和文档
- 依赖要求
- 兼容性信息

**用户交互**:
- 插件安装/更新/卸载按钮
- 插件评分和评论
- 收藏和分享功能
- 问题反馈入口

**UI组件**:
- 自定义卡片组件
- 自定义评分组件
- 自定义按钮组件
- 自定义标签页组件
- 自定义图片组件

### 8.3 插件商店设置
**服务器配置**:
- 主商店服务器地址
- 镜像服务器列表 (类似Maven镜像)
- 服务器连接测试
- 自动故障转移设置
- 服务器优先级配置

**下载设置**:
- 下载目录配置
- 并发下载数限制
- 下载超时设置
- 断点续传支持
- 自动更新检查间隔

**安全设置**:
- 插件签名验证
- 可信开发者列表
- 插件沙盒运行
- 权限控制设置

**UI组件**:
- 自定义输入框组件
- 自定义数据表格组件
- 自定义数字输入组件
- 自定义开关组件

### 8.4 已安装插件管理
**插件列表管理**:
- 已安装插件列表
- 插件状态显示 (启用/禁用/需要更新)
- 批量操作 (启用/禁用/更新/卸载)
- 插件配置快速入口

**更新管理**:
- 可更新插件提醒
- 一键更新所有插件
- 更新历史记录
- 版本回滚功能

**UI组件**:
- 自定义数据表格组件
- 自定义标签组件
- 自定义确认弹窗组件
- 自定义时间线组件

## 9. 设置界面设计

### 9.1 代理设置页面
**端口配置**:
- 统一代理端口设置 (8888)
- 端口可用性检测
- 端口冲突处理

**SSL证书管理**:
- 根证书生成和安装
- 证书状态显示
- 证书路径配置
- 证书更新功能

**上游代理**:
- 代理链配置
- 认证信息设置
- 连接测试功能

**UI组件**:
- 自定义数字输入组件
- 自定义文件上传组件
- 自定义数据表格组件
- 自定义按钮组件

### 9.2 界面设置页面
**主题配置**:
- 浅色/深色主题切换
- 自定义主题颜色
- 字体大小调整
- 界面密度设置

**语言设置**:
- 中文/英文切换
- 时间格式设置
- 数字格式设置

**布局配置**:
- 侧边栏宽度
- 面板默认大小
- 工具栏按钮配置

**UI组件**:
- 自定义下拉选择组件
- 自定义滑块组件
- 自定义颜色选择器组件
- 自定义开关组件

### 9.3 主题定制页面
**主题管理界面**:
- 主题列表展示 (内置主题 + 用户自定义主题)
- 主题预览卡片 (实时缩略图预览)
- 主题应用、编辑、删除、导入导出操作
- 主题分类 (深色、浅色、高对比度、彩色等)
- 主题搜索和标签过滤

**主题编辑器**:
- 可视化颜色编辑器 (颜色选择器、HSL/RGB/HEX输入)
- 实时预览面板 (显示界面变化效果)
- 颜色变量管理 (主色调、辅助色、背景色、文字色等)
- 预设颜色方案 (Material Design、Solarized、Monokai等)
- 组件级别的样式定制

**字体和排版设置**:
- 字体族选择 (系统字体 + Web字体)
- 字体大小和行高调整
- 字体粗细和样式设置
- 代码字体专门配置
- 文字渲染选项 (抗锯齿、子像素渲染)

**界面元素定制**:
- 圆角半径调整
- 边框样式和宽度
- 阴影和透明度
- 动画速度和效果
- 间距和内边距

**语法高亮配置**:
- 代码编辑器主题选择
- 语法元素颜色定制 (关键字、字符串、注释等)
- 背景和选择高亮色
- 行号和折叠标记样式

**UI组件**:
- 自定义颜色选择器组件
- 自定义滑块组件
- 自定义下拉选择组件
- 自定义数字输入组件
- 自定义卡片组件
- 自定义标签页组件
- 自定义文件上传组件

### 9.4 快捷键设置页面
**快捷键配置界面**:
- 功能分类树形结构 (代理控制、会话管理、插件操作等)
- 快捷键绑定输入框
- 快捷键冲突检测和提示
- 快捷键组合验证 (Ctrl/Alt/Shift + 按键)
- 默认快捷键恢复功能

**快捷键管理**:
- 快捷键搜索和过滤
- 快捷键导入导出 (JSON格式)
- 快捷键使用统计
- 快捷键帮助和说明
- 全局快捷键 vs 局部快捷键设置

**冲突解决**:
- 自动冲突检测
- 冲突解决建议
- 替代快捷键推荐
- 冲突历史记录

**UI组件**:
- 自定义树形组件
- 自定义快捷键捕获组件
- 自定义消息组件
- 自定义输入框组件
- 自定义按钮组件
- 自定义标签组件

### 9.5 高级设置页面
**性能配置**:
- 内存使用限制
- 数据缓存设置
- 日志级别配置
- 自动清理规则

**快捷键设置**:
- 快捷键自定义配置界面
- 快捷键冲突检测和解决
- 快捷键导入/导出功能
- 上下文相关快捷键设置
- 快捷键重置为默认值
- 快捷键帮助和提示显示

**插件管理**:
- 插件目录设置
- 插件自动更新
- 插件安全策略
- 插件商店服务器配置
- 插件缓存管理

**UI组件**:
- 自定义选择按钮组件
- 自定义开关组件
- 自定义输入框组件
- 自定义树形表格组件
- 自定义快捷键捕获组件
- 自定义输入组合组件

## 10. 用户体验需求

### 10.1 响应式设计
**窗口适配**:
- 最小窗口尺寸: 1024x768
- 支持窗口大小实时调整
- 组件自适应布局
- 关键信息优先显示

**分辨率支持**:
- 标准分辨率 (1920x1080)
- 高分辨率 (2K/4K)
- 超宽屏适配

### 10.2 交互设计
**操作反馈**:
- 按钮点击反馈
- 加载状态指示
- 操作成功/失败提示
- 进度状态展示

**快捷操作**:
- 双击快速操作
- 拖拽功能支持
- 右键上下文菜单
- 键盘快捷键支持

### 10.3 无障碍设计
**可访问性**:
- 键盘导航支持
- 焦点指示清晰
- 高对比度模式
- 屏幕阅读器支持

### 10.4 国际化支持
**多语言**:
- 界面文本国际化
- 日期时间格式本地化
- 数字格式本地化
- 错误消息本地化

**语言切换**:
- 运行时语言切换
- 语言包动态加载
- 界面实时更新

## 11. 五区域拖拽布局技术实现

### 11.1 布局架构设计
**五区域布局结构**:
```typescript
interface FiveRegionLayout {
  top: RegionConfig;      // 顶部工具栏区域
  bottom: RegionConfig;   // 底部状态栏区域
  left: RegionConfig;     // 左侧请求列表区域
  center: RegionConfig;   // 中央请求详情区域
  right: RegionConfig;    // 右侧响应详情区域
}

interface RegionConfig {
  id: string;           // 区域唯一标识
  title: string;        // 面板标题
  width?: string;       // 宽度 (%, px, fr)
  height?: string;      // 高度 (%, px, fr)
  minWidth?: number;    // 最小宽度 (px)
  minHeight?: number;   // 最小高度 (px)
  maxWidth?: number;    // 最大宽度 (px)
  maxHeight?: number;   // 最大高度 (px)
  resizable: boolean;   // 是否可调整大小
  pinned: boolean;      // 是否固定 (图钉状态)
  collapsible: boolean; // 是否可折叠
  collapsed: boolean;   // 是否已折叠
  visible: boolean;     // 是否可见
}
```

### 11.2 图钉固定机制
**固定状态控制**:
```typescript
class PinController {
  private pinnedStates: Map<string, boolean> = new Map();
  
  // 切换固定状态
  togglePin(regionId: string): void {
    const isPinned = this.pinnedStates.get(regionId) || false;
    this.pinnedStates.set(regionId, !isPinned);
    this.updateResizeHandlers(regionId, !isPinned);
  }
  
  // 更新拖拽处理器
  private updateResizeHandlers(regionId: string, pinned: boolean): void {
    const region = document.querySelector(`[data-region="${regionId}"]`);
    const resizeHandles = region?.querySelectorAll('.resize-handle');
    
    resizeHandles?.forEach(handle => {
      if (pinned) {
        handle.classList.add('disabled');
        handle.style.cursor = 'default';
      } else {
        handle.classList.remove('disabled');
        handle.style.cursor = 'col-resize'; // 或 'row-resize'
      }
    });
  }
}
```

### 11.3 拖拽调整实现
**拖拽处理器**:
```typescript
class ResizeHandler {
  private isDragging = false;
  private startPos = { x: 0, y: 0 };
  private startSize = { width: 0, height: 0 };
  
  constructor(private regionId: string, private direction: 'horizontal' | 'vertical') {
    this.setupEventListeners();
  }
  
  private setupEventListeners(): void {
    const handle = document.querySelector(`[data-resize="${this.regionId}"]`);
    
    handle?.addEventListener('mousedown', (e) => {
      if (this.isPinned()) return; // 固定状态下禁用拖拽
      
      this.isDragging = true;
      this.startPos = { x: e.clientX, y: e.clientY };
      this.startSize = this.getCurrentSize();
      
      document.addEventListener('mousemove', this.onMouseMove);
      document.addEventListener('mouseup', this.onMouseUp);
      
      // 显示拖拽辅助线
      this.showGuideLine();
    });
  }
  
  private onMouseMove = (e: MouseEvent): void => {
    if (!this.isDragging) return;
    
    const deltaX = e.clientX - this.startPos.x;
    const deltaY = e.clientY - this.startPos.y;
    
    if (this.direction === 'horizontal') {
      const newWidth = this.startSize.width + deltaX;
      this.updateRegionSize({ width: Math.max(newWidth, this.getMinWidth()) });
    } else {
      const newHeight = this.startSize.height + deltaY;
      this.updateRegionSize({ height: Math.max(newHeight, this.getMinHeight()) });
    }
    
    // 更新辅助线位置
    this.updateGuideLine(e.clientX, e.clientY);
  };
  
  private onMouseUp = (): void => {
    this.isDragging = false;
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('mouseup', this.onMouseUp);
    
    // 隐藏拖拽辅助线
    this.hideGuideLine();
    
    // 保存布局配置
    this.saveLayoutConfig();
  };
}
```

### 11.4 布局持久化
**配置保存和恢复**:
```typescript
class LayoutPersistence {
  private storageKey = 'proxy-tool-layout-config';
  
  // 保存布局配置
  saveLayout(config: FiveRegionLayout): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(config));
    } catch (error) {
      console.warn('Failed to save layout config:', error);
    }
  }
  
  // 恢复布局配置
  loadLayout(): FiveRegionLayout | null {
    try {
      const stored = localStorage.getItem(this.storageKey);
      return stored ? JSON.parse(stored) : null;
    } catch (error) {
      console.warn('Failed to load layout config:', error);
      return null;
    }
  }
  
  // 重置为默认布局
  resetLayout(): FiveRegionLayout {
    const defaultLayout: FiveRegionLayout = {
      top: { 
        id: 'toolbar', 
        title: '工具栏', 
        height: '60px', 
        resizable: false, 
        pinned: true 
      },
      bottom: { 
        id: 'status', 
        title: '状态信息', 
        height: '120px', 
        resizable: true, 
        pinned: false 
      },
      left: { 
        id: 'requests', 
        title: '请求列表', 
        width: '20%', 
        resizable: true, 
        pinned: false 
      },
      center: { 
        id: 'request-detail', 
        title: '请求详情', 
        width: '40%', 
        resizable: true, 
        pinned: false 
      },
      right: { 
        id: 'response-detail', 
        title: '响应详情', 
        width: '40%', 
        resizable: true, 
        pinned: false 
      }
    };
    
    this.saveLayout(defaultLayout);
    return defaultLayout;
  }
}
```

### 11.5 Vue组件实现
**主布局组件**:
```vue
<template>
  <div class="five-region-layout">
    <!-- 顶部区域 -->
    <div class="region-top" :style="topStyles">
      <div class="region-header">
        <span class="region-title">{{ layout.top.title }}</span>
        <pin-button :pinned="layout.top.pinned" @toggle="togglePin('top')" />
      </div>
      <slot name="top" />
    </div>
    
    <!-- 中间水平分割区域 -->
    <div class="region-middle" :style="middleStyles">
      <!-- 左侧区域 -->
      <div class="region-left" :style="leftStyles">
        <div class="region-header">
          <span class="region-title">{{ layout.left.title }}</span>
          <pin-button :pinned="layout.left.pinned" @toggle="togglePin('left')" />
        </div>
        <slot name="left" />
        <resize-handle 
          v-if="!layout.left.pinned"
          direction="vertical"
          @resize="onResize('left', $event)"
        />
      </div>
      
      <!-- 中央区域 -->
      <div class="region-center" :style="centerStyles">
        <div class="region-header">
          <span class="region-title">{{ layout.center.title }}</span>
          <pin-button :pinned="layout.center.pinned" @toggle="togglePin('center')" />
        </div>
        <slot name="center" />
        <resize-handle 
          v-if="!layout.center.pinned"
          direction="vertical"
          @resize="onResize('center', $event)"
        />
      </div>
      
      <!-- 右侧区域 -->
      <div class="region-right" :style="rightStyles">
        <div class="region-header">
          <span class="region-title">{{ layout.right.title }}</span>
          <pin-button :pinned="layout.right.pinned" @toggle="togglePin('right')" />
        </div>
        <slot name="right" />
      </div>
    </div>
    
    <!-- 底部区域 -->
    <div class="region-bottom" :style="bottomStyles">
      <div class="region-header">
        <span class="region-title">{{ layout.bottom.title }}</span>
        <pin-button :pinned="layout.bottom.pinned" @toggle="togglePin('bottom')" />
      </div>
      <slot name="bottom" />
      <resize-handle 
        v-if="!layout.bottom.pinned"
        direction="horizontal"
        @resize="onResize('bottom', $event)"
      />
    </div>
  </div>
</template>
```

## 12. 性能要求

### 12.1 界面响应
- 界面操作响应时间 < 100ms
- 拖拽调整响应时间 < 16ms (60fps)
- 数据加载动画提示
- 大数据量分页处理
- 虚拟滚动优化

### 12.2 内存管理
- 合理的内存使用
- 及时清理不用数据
- 避免内存泄漏
- 大对象懒加载
- 布局配置内存优化

### 12.3 渲染优化
- 组件按需加载
- 虚拟化长列表
- 图片懒加载
- 动画性能优化
- 拖拽过程中的重绘优化 