# 快捷键配置系统需求说明

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



## 1. 快捷键系统概述

快捷键配置系统为用户提供全面的键盘快捷键自定义功能，支持全局快捷键、上下文相关快捷键、快捷键冲突检测和解决方案，大幅提升用户操作效率。

### 1.1 核心特性
- **全面的快捷键支持**: 支持单键、组合键（Ctrl/Alt/Shift/Meta + 按键）
- **可视化配置界面**: 直观的快捷键设置和管理界面
- **智能冲突检测**: 自动检测快捷键冲突并提供解决方案
- **上下文感知**: 支持全局和局部（特定界面/组件）快捷键
- **导入导出功能**: 支持快捷键配置的备份和恢复
- **实时生效**: 快捷键配置修改后立即生效，无需重启

## 2. 快捷键分类和范围

### 2.1 按功能分类
**代理控制类**:
- 启动/停止代理服务
- 切换代理模式
- 代理设置快速访问

**会话管理类**:
- 新建会话
- 保存会话
- 切换会话
- 导入/导出会话

**请求操作类**:
- 选择请求
- 删除请求
- 重放请求
- 复制请求信息
- 清空请求列表

**界面操作类**:
- 切换面板显示/隐藏
- 调整面板大小
- 切换主题
- 全屏/窗口模式

**插件管理类**:
- 打开插件管理
- 启用/禁用插件
- 插件商店访问
- 插件配置

**项目管理类**:
- 新建项目
- 打开项目
- 保存项目
- 项目设置

**安全测试类**:
- 开始漏洞扫描
- 模糊测试启动
- 查看测试结果

### 2.2 按作用域分类
**全局快捷键**:
- 在应用程序的任何位置都生效
- 通常用于主要功能操作
- 优先级最高

**上下文快捷键**:
- 仅在特定界面或组件中生效
- 例如：请求列表中的快捷键仅在列表聚焦时生效
- 可以复用相同的键位但有不同功能

**编辑器快捷键**:
- 代码编辑器专用快捷键
- 包括代码格式化、搜索替换等
- 与编辑器组件紧密集成

## 3. 快捷键配置数据模型

### 3.1 快捷键定义结构
```json
{
  "shortcuts": {
    "global": {
      "proxy.toggle": {
        "keys": ["F9"],
        "description": "启动/停止代理服务",
        "category": "代理控制",
        "enabled": true,
        "context": "global"
      },
      "session.new": {
        "keys": ["Ctrl+N"],
        "description": "新建会话",
        "category": "会话管理",
        "enabled": true,
        "context": "global"
      }
    },
    "contextual": {
      "request-list": {
        "request.delete": {
          "keys": ["Delete"],
          "description": "删除选中请求",
          "category": "请求操作",
          "enabled": true,
          "context": "request-list"
        },
        "request.replay": {
          "keys": ["F5"],
          "description": "重放选中请求",
          "category": "请求操作",
          "enabled": true,
          "context": "request-list"
        }
      },
      "editor": {
        "editor.format": {
          "keys": ["Ctrl+Shift+F"],
          "description": "格式化代码",
          "category": "编辑器",
          "enabled": true,
          "context": "editor"
        }
      }
    }
  },
  "metadata": {
    "version": "1.0.0",
    "exportedAt": "2024-01-01T00:00:00Z",
    "conflicts": [],
    "customizations": []
  }
}
```

### 3.2 快捷键元数据
**键位表示**:
- 单个键: `["F5"]`, `["Escape"]`
- 组合键: `["Ctrl+S"]`, `["Alt+Shift+D"]`
- 多个快捷键: `["Ctrl+S", "F2"]` (任一键位都能触发)

**冲突检测数据**:
```json
{
  "conflicts": [
    {
      "key": "Ctrl+S",
      "conflictingActions": [
        {
          "action": "session.save",
          "context": "global",
          "priority": 1
        },
        {
          "action": "editor.save",
          "context": "editor",
          "priority": 2
        }
      ],
      "resolution": "context-priority",
      "resolvedAt": "2024-01-01T00:00:00Z"
    }
  ]
}
```

## 4. 快捷键配置界面设计

### 4.1 主配置界面布局
**页面结构**:
- **左侧分类树**: 按功能分类显示快捷键组
- **中间配置区**: 快捷键列表和编辑界面
- **右侧操作面板**: 快捷键测试、导入导出、重置等

**功能分组树形结构**:
```
📁 代理控制
  ├─ 启动/停止代理服务
  ├─ 切换代理模式
  └─ 代理设置
📁 会话管理
  ├─ 新建会话
  ├─ 保存会话
  ├─ 打开会话
  └─ 会话切换
📁 请求操作
  ├─ 请求选择
  ├─ 请求删除
  ├─ 请求重放
  └─ 请求复制
📁 界面操作
  ├─ 面板切换
  ├─ 主题切换
  └─ 全屏模式
📁 插件管理
  ├─ 插件商店
  ├─ 插件启用/禁用
  └─ 插件配置
📁 编辑器
  ├─ 代码格式化
  ├─ 搜索替换
  └─ 代码折叠
```

### 4.2 快捷键编辑组件
**快捷键捕获组件**:
- 点击输入框进入快捷键捕获模式
- 实时显示用户按下的键位组合
- 支持多键序列录制
- 提供清除和重置功能

**快捷键验证**:
- 实时检测键位组合的有效性
- 检测与系统快捷键的冲突
- 检测与其他应用快捷键的冲突
- 检测与现有配置的冲突

**视觉反馈**:
- 有效快捷键: 绿色边框
- 冲突快捷键: 红色边框 + 警告图标
- 系统保留: 橙色边框 + 提示信息
- 录制中: 蓝色边框 + 动画效果

### 4.3 冲突检测和解决界面
**冲突提示**:
- 实时显示冲突的快捷键
- 详细说明冲突的原因和影响
- 提供冲突解决建议

**解决方案选项**:
1. **覆盖现有**: 使用新设置覆盖冲突的快捷键
2. **保留现有**: 保持原快捷键不变，取消新设置
3. **上下文优先**: 根据上下文优先级自动解决
4. **手动分配**: 为冲突的功能重新分配快捷键

**冲突解决向导**:
- 列出所有冲突项
- 提供批量解决选项
- 支持预览解决结果
- 确认后应用更改

### 4.4 快捷键搜索和过滤
**搜索功能**:
- 按功能名称搜索
- 按快捷键组合搜索
- 按分类搜索
- 模糊匹配支持

**过滤选项**:
- 显示已配置的快捷键
- 显示未配置的功能
- 显示有冲突的快捷键
- 按上下文范围过滤
- 按启用状态过滤

## 5. 技术实现要求

### 5.1 快捷键监听和处理
**事件监听**:
- 使用Electron的globalShortcut API处理全局快捷键
- 使用Vue的键盘事件处理器处理局部快捷键
- 支持键盘事件的捕获和阻止冒泡

**快捷键解析**:
```typescript
interface ShortcutEvent {
  keys: string[];           // 键位组合
  ctrlKey: boolean;        // Ctrl 键状态
  altKey: boolean;         // Alt 键状态
  shiftKey: boolean;       // Shift 键状态
  metaKey: boolean;        // Meta 键状态
  context: string;         // 上下文信息
  timestamp: number;       // 触发时间戳
}

interface ShortcutAction {
  id: string;              // 动作唯一标识
  handler: Function;       // 处理函数
  priority: number;        // 优先级
  enabled: boolean;        // 是否启用
  context: string[];       // 有效上下文
}
```

**快捷键路由**:
- 根据当前上下文确定有效的快捷键
- 按优先级执行快捷键动作
- 支持快捷键的禁用和启用
- 提供快捷键执行的日志记录

### 5.2 配置存储和同步
**本地存储**:
- 使用Electron的userData目录存储配置
- JSON格式配置文件，支持版本控制
- 配置文件加密保护（可选）

**实时同步**:
- 配置修改后立即保存
- 支持配置的实时生效
- 跨窗口的配置同步
- 配置变化的事件通知

### 5.3 快捷键冲突检测算法
**冲突检测逻辑**:
```typescript
class ShortcutConflictDetector {
  detectConflicts(newShortcut: Shortcut): ConflictResult[] {
    const conflicts: ConflictResult[] = [];
    
    // 检测全局快捷键冲突
    const globalConflicts = this.checkGlobalConflicts(newShortcut);
    conflicts.push(...globalConflicts);
    
    // 检测上下文快捷键冲突
    const contextConflicts = this.checkContextConflicts(newShortcut);
    conflicts.push(...contextConflicts);
    
    // 检测系统快捷键冲突
    const systemConflicts = this.checkSystemConflicts(newShortcut);
    conflicts.push(...systemConflicts);
    
    return conflicts;
  }
  
  resolveConflict(conflict: ConflictResult, resolution: ResolutionStrategy): void {
    switch (resolution) {
      case 'override':
        this.overrideExisting(conflict);
        break;
      case 'keep-existing':
        this.rejectNew(conflict);
        break;
      case 'context-priority':
        this.resolveByContext(conflict);
        break;
      case 'manual':
        this.showManualResolution(conflict);
        break;
    }
  }
}
```

## 6. 预定义快捷键方案

### 6.1 默认快捷键配置
**通用操作**:
- `Ctrl+N`: 新建会话/项目
- `Ctrl+O`: 打开会话/项目
- `Ctrl+S`: 保存当前会话/项目
- `Ctrl+Shift+S`: 另存为
- `Ctrl+Z`: 撤销操作
- `Ctrl+Y`: 重做操作
- `F1`: 帮助文档
- `F11`: 全屏切换

**代理控制**:
- `F9`: 启动/停止代理服务
- `Ctrl+Shift+P`: 代理设置
- `Alt+P`: 代理状态面板

**请求操作**:
- `F5`: 重放选中请求
- `Delete`: 删除选中请求
- `Ctrl+A`: 全选请求
- `Ctrl+C`: 复制请求信息
- `Ctrl+F`: 搜索请求
- `Ctrl+R`: 刷新请求列表

**界面操作**:
- `Ctrl+1-9`: 切换到不同面板
- `Ctrl+Shift+T`: 切换主题
- `Ctrl+B`: 切换侧边栏显示
- `F12`: 开发者工具

**插件操作**:
- `Ctrl+Shift+E`: 打开插件商店
- `Ctrl+Shift+M`: 插件管理界面
- `Ctrl+Shift+I`: 安装插件

### 6.2 快捷键方案模板
**Web开发者方案**:
- 针对Web开发人员优化的快捷键配置
- 突出HTTP调试和API测试功能
- 兼容常见开发工具的快捷键

**安全测试方案**:
- 针对安全测试人员的快捷键配置
- 突出漏洞扫描和安全测试功能
- 快速访问安全工具和报告

**效率优先方案**:
- 最小化鼠标操作的快捷键配置
- 所有主要功能都有对应快捷键
- 支持快速的键盘操作流程

## 7. 用户体验设计

### 7.1 学习辅助功能
**快捷键提示**:
- 悬停提示显示可用快捷键
- 菜单项显示对应快捷键
- 快捷键帮助卡片
- 快捷键速查表

**引导功能**:
- 新用户快捷键介绍向导
- 常用快捷键推荐
- 个性化快捷键建议
- 使用统计和优化建议

### 7.2 可访问性支持
**无障碍设计**:
- 支持屏幕阅读器
- 高对比度快捷键显示
- 键盘导航支持
- 语音快捷键提示

**多语言支持**:
- 快捷键描述的国际化
- 不同键盘布局的适配
- 区域性快捷键约定支持

## 8. 测试和验证

### 8.1 功能测试
**基础功能测试**:
- 快捷键设置和修改
- 冲突检测准确性
- 导入导出功能
- 实时生效验证

**兼容性测试**:
- 不同操作系统的快捷键支持
- 不同键盘布局的兼容性
- 外部设备快捷键支持
- 国际化键盘支持

### 8.2 性能测试
**响应性能**:
- 快捷键触发响应时间 < 50ms
- 配置界面加载性能
- 大量快捷键配置的处理性能
- 冲突检测算法性能

### 8.3 用户体验测试
**易用性测试**:
- 快捷键配置流程的直观性
- 冲突解决流程的易用性
- 帮助文档的完整性
- 错误提示的清晰性

## 9. 后续扩展计划

### 9.1 高级功能
**宏录制功能**:
- 录制一系列操作为宏
- 将宏绑定到快捷键
- 宏的编辑和管理
- 宏的导入导出

**条件快捷键**:
- 基于上下文条件的快捷键
- 时间相关的快捷键
- 状态相关的快捷键

### 9.2 智能化功能
**自适应快捷键**:
- 基于使用习惯的快捷键推荐
- 智能冲突解决
- 快捷键使用模式分析
- 个性化优化建议 