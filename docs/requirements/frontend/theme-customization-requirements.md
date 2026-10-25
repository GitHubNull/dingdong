# 主题定制系统需求说明

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



## 1. 主题定制系统概述

主题定制系统为用户提供全面的界面视觉定制功能，类似于VSCode和vim的主题系统，支持颜色、字体、布局等多维度的个性化配置，让用户能够创建完全符合个人喜好和工作需求的界面主题。

### 1.1 核心特性
- **丰富的主题支持**: 内置多种经典主题，支持用户自定义主题
- **可视化编辑器**: 实时预览的主题编辑界面
- **全面的定制选项**: 颜色、字体、布局、动画等全方位定制
- **主题管理**: 主题导入导出、分享、版本管理
- **智能适配**: 自动适配深色/浅色模式，响应系统主题
- **性能优化**: 主题切换流畅，CSS变量优化

## 2. 主题数据模型

### 2.1 主题配置结构
```json
{
  "theme": {
    "meta": {
      "name": "自定义主题",
      "author": "用户名",
      "version": "1.0.0",
      "description": "主题描述",
      "category": "dark",
      "tags": ["dark", "blue", "professional"],
      "createdAt": "2024-01-01T00:00:00Z",
      "updatedAt": "2024-01-01T00:00:00Z",
      "screenshot": "base64-encoded-image",
      "baseTheme": "dark-default"
    },
    "colors": {
      "primary": {
        "50": "#eff6ff",
        "100": "#dbeafe", 
        "500": "#3b82f6",
        "600": "#2563eb",
        "900": "#1e3a8a"
      },
      "surface": {
        "ground": "#ffffff",
        "section": "#f8fafc",
        "card": "#ffffff",
        "overlay": "#ffffff",
        "border": "#e2e8f0",
        "hover": "#f1f5f9"
      },
      "text": {
        "color": "#0f172a",
        "color-secondary": "#475569",
        "color-muted": "#94a3b8"
      },
      "state": {
        "success": "#22c55e",
        "info": "#3b82f6", 
        "warn": "#f59e0b",
        "error": "#ef4444"
      }
    },
    "typography": {
      "fontFamily": {
        "sans": ["Inter", "system-ui", "sans-serif"],
        "mono": ["Fira Code", "Monaco", "Consolas", "monospace"]
      },
      "fontSize": {
        "xs": "0.75rem",
        "sm": "0.875rem",
        "base": "1rem",
        "lg": "1.125rem",
        "xl": "1.25rem"
      },
      "lineHeight": {
        "tight": "1.25",
        "normal": "1.5",
        "relaxed": "1.75"
      },
      "fontWeight": {
        "normal": "400",
        "medium": "500", 
        "semibold": "600",
        "bold": "700"
      }
    },
    "layout": {
      "borderRadius": {
        "none": "0px",
        "sm": "0.125rem",
        "md": "0.375rem",
        "lg": "0.5rem",
        "xl": "0.75rem"
      },
      "spacing": {
        "xs": "0.25rem",
        "sm": "0.5rem",
        "md": "1rem", 
        "lg": "1.5rem",
        "xl": "3rem"
      },
      "shadow": {
        "sm": "0 1px 2px 0 rgb(0 0 0 / 0.05)",
        "md": "0 4px 6px -1px rgb(0 0 0 / 0.1)",
        "lg": "0 10px 15px -3px rgb(0 0 0 / 0.1)"
      }
    },
    "animation": {
      "duration": {
        "fast": "150ms",
        "normal": "300ms", 
        "slow": "500ms"
      },
      "easing": {
        "ease-in-out": "cubic-bezier(0.4, 0, 0.2, 1)",
        "ease-out": "cubic-bezier(0, 0, 0.2, 1)"
      }
    },
    "editor": {
      "background": "#1e1e1e",
      "foreground": "#d4d4d4",
      "selection": "#264f78",
      "lineNumber": "#858585",
      "cursor": "#ffffff",
      "syntax": {
        "keyword": "#569cd6",
        "string": "#ce9178",
        "comment": "#6a9955", 
        "number": "#b5cea8",
        "operator": "#d4d4d4",
        "function": "#dcdcaa",
        "variable": "#9cdcfe",
        "type": "#4ec9b0"
      }
    }
  }
}
```

### 2.2 主题变量映射
**CSS变量系统**:
```css
:root {
  /* 主色调 */
  --primary-color: #{colors.primary.500};
  --primary-color-text: #ffffff;
  
  /* 表面颜色 */
  --surface-ground: #{colors.surface.ground};
  --surface-section: #{colors.surface.section};
  --surface-card: #{colors.surface.card};
  --surface-overlay: #{colors.surface.overlay};
  --surface-border: #{colors.surface.border};
  --surface-hover: #{colors.surface.hover};
  
  /* 文字颜色 */
  --text-color: #{colors.text.color};
  --text-color-secondary: #{colors.text.color-secondary};
  --text-color-muted: #{colors.text.color-muted};
  
  /* 字体 */
  --font-family: #{typography.fontFamily.sans};
  --font-family-mono: #{typography.fontFamily.mono};
  --font-size-base: #{typography.fontSize.base};
  --line-height-base: #{typography.lineHeight.normal};
  
  /* 布局 */
  --border-radius: #{layout.borderRadius.md};
  --spacing-base: #{layout.spacing.md};
  --shadow-base: #{layout.shadow.md};
  
  /* 动画 */
  --transition-duration: #{animation.duration.normal};
  --transition-easing: #{animation.easing.ease-in-out};
}
```

## 3. 主题定制界面设计

### 3.1 主题管理页面
**主题库浏览**:
- 主题网格/列表视图切换
- 主题预览卡片 (包含缩略图、名称、作者、评分)
- 主题分类筛选 (深色、浅色、彩色、高对比度、专业、创意等)
- 主题搜索功能 (按名称、标签、作者搜索)
- 主题排序 (热门、最新、评分、名称)

**主题操作**:
- 主题应用 (一键切换)
- 主题收藏和管理
- 主题导入 (支持 .json、.theme 格式)
- 主题导出和分享
- 主题删除和恢复

**内置主题库**:
- **经典主题**: 默认浅色、默认深色、高对比度
- **流行主题**: Material Design、Fluent Design、macOS风格
- **编程主题**: VSCode Dark+、Monokai、Solarized、Dracula、One Dark
- **专业主题**: 商务蓝、企业灰、科技绿
- **创意主题**: 渐变彩虹、霓虹夜景、温暖橙调

### 3.2 主题编辑器界面
**编辑器布局**:
- **左侧配置面板**: 颜色、字体、布局、动画等配置选项
- **中央预览区域**: 实时预览主题效果的界面
- **右侧属性面板**: 当前选中元素的详细属性编辑

**颜色编辑区域**:
- **调色板**: 主色调、辅助色、状态色的色彩管理
- **颜色选择器**: 支持HSL、RGB、HEX等多种格式
- **预设方案**: Material Design、Flat UI、Bootstrap等预设色彩方案
- **颜色变量**: 自定义颜色变量和引用关系
- **对比度检查**: 自动检测文字和背景的对比度是否符合无障碍标准

**字体编辑区域**:
- **字体族选择**: 系统字体、Web字体、Google Fonts集成
- **字体属性**: 大小、行高、字重、字间距调整
- **字体预览**: 实时预览不同字体在界面中的效果
- **代码字体**: 专门的代码编辑器字体配置

**布局编辑区域**:
- **圆角设置**: 全局圆角、组件级圆角调整
- **间距配置**: 内边距、外边距、组件间距
- **边框样式**: 边框颜色、宽度、样式
- **阴影效果**: 多层阴影、模糊程度、偏移量
- **透明度**: 组件透明度和毛玻璃效果

**动画编辑区域**:
- **过渡动画**: 页面切换、组件显隐动画
- **动画速度**: 快速、标准、缓慢三档调节
- **缓动函数**: 线性、缓入、缓出、弹性等效果
- **交互反馈**: 悬停、点击、焦点状态的动画效果

### 3.3 语法高亮编辑器
**编辑器主题配置**:
- **背景设置**: 编辑器背景色、行号背景、选中行背景
- **文字颜色**: 默认文字、行号、光标颜色
- **选择和高亮**: 选中文本、搜索高亮、括号匹配
- **滚动条和边框**: 滚动条样式、编辑器边框

**语法元素配置**:
- **关键字**: 编程语言关键字颜色 (if、for、function等)
- **字符串**: 字符串和模板字面量颜色
- **注释**: 单行注释、多行注释、文档注释
- **数字**: 整数、浮点数、十六进制数
- **操作符**: 算术、逻辑、比较操作符
- **函数**: 函数名、方法调用
- **变量**: 变量名、参数、属性
- **类型**: 数据类型、类名、接口名

**预设编辑器主题**:
- **VSCode风格**: Dark+、Light+、Monokai、Quiet Light
- **经典主题**: Sublime Text、Atom、Vim、Emacs
- **现代主题**: GitHub Dark/Light、Material Theme、One Dark Pro
- **特色主题**: Dracula、Nord、Solarized、Tomorrow

### 3.4 实时预览系统
**预览内容**:
- **主界面预览**: 工具栏、侧边栏、主内容区的主题效果
- **组件预览**: 按钮、输入框、表格、对话框等组件样式
- **代码编辑器预览**: 语法高亮、行号、滚动条效果
- **图表预览**: 数据可视化图表的主题适配

**预览模式**:
- **分屏预览**: 编辑器和预览区域并排显示
- **全屏预览**: 全屏查看主题效果
- **设备预览**: 模拟不同屏幕尺寸下的主题效果
- **对比预览**: 与其他主题进行对比显示

## 4. 技术实现要求

### 4.1 主题引擎架构
**主题加载系统**:
```typescript
interface ThemeEngine {
  // 主题管理
  loadTheme(themeId: string): Promise<Theme>;
  applyTheme(theme: Theme): void;
  createTheme(baseTheme?: Theme): Theme;
  saveTheme(theme: Theme): Promise<void>;
  
  // 主题变换
  switchTheme(fromTheme: Theme, toTheme: Theme, animated?: boolean): void;
  previewTheme(theme: Theme, element?: HTMLElement): void;
  resetPreview(): void;
  
  // 主题验证
  validateTheme(theme: Theme): ThemeValidationResult;
  generateVariables(theme: Theme): CSSVariables;
  
  // 事件系统
  onThemeChange(callback: (theme: Theme) => void): void;
  onThemeError(callback: (error: Error) => void): void;
}

interface Theme {
  meta: ThemeMeta;
  colors: ColorScheme;
  typography: Typography;
  layout: Layout;
  animation: Animation;
  editor: EditorTheme;
}

interface ThemeValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  accessibility: AccessibilityCheck;
}
```

**CSS变量动态更新**:
```typescript
class ThemeApplier {
  applyTheme(theme: Theme): void {
    const cssVariables = this.generateCSSVariables(theme);
    const rootElement = document.documentElement;
    
    // 批量更新CSS变量
    Object.entries(cssVariables).forEach(([property, value]) => {
      rootElement.style.setProperty(property, value);
    });
    
    // 触发主题变更事件
    this.emitThemeChange(theme);
  }
  
  private generateCSSVariables(theme: Theme): Record<string, string> {
    return {
      '--primary-color': theme.colors.primary['500'],
      '--surface-ground': theme.colors.surface.ground,
      '--text-color': theme.colors.text.color,
      '--font-family': theme.typography.fontFamily.sans.join(', '),
      '--border-radius': theme.layout.borderRadius.md,
      // ... 更多变量
    };
  }
}
```

### 4.2 主题持久化
**本地存储**:
- 使用localStorage存储用户选择的主题ID
- 使用IndexedDB存储自定义主题数据
- 支持主题数据的版本控制和迁移
- 主题缓存机制，提升加载性能

**主题同步**:
- 支持云端主题同步（可选）
- 主题导入导出功能
- 多设备间主题配置同步

### 4.3 性能优化
**加载优化**:
- 主题资源懒加载
- CSS变量批量更新
- 动画性能优化
- 内存使用控制

**渲染优化**:
- 避免重复的样式计算
- 使用CSS-in-JS优化
- 组件级主题隔离
- 虚拟化大列表的主题应用

### 4.4 兼容性处理
**浏览器兼容**:
- CSS变量兼容性检测
- 降级方案处理
- 前缀自动添加

**系统集成**:
- 响应系统深色/浅色模式
- 高对比度模式支持
- 系统颜色方案集成

## 5. 主题定制功能特性

### 5.1 智能主题生成
**基于图片的主题生成**:
- 从用户上传的图片中提取主色调
- 自动生成协调的配色方案
- 智能调整对比度和可读性

**AI辅助配色**:
- 基于色彩理论的自动配色建议
- 无障碍友好的颜色推荐
- 情感化配色方案生成

### 5.2 主题分享系统
**主题导出格式**:
- JSON格式 (完整主题数据)
- CSS格式 (可直接使用的样式文件)
- VSCode主题格式 (兼容VSCode主题)
- 图片格式 (主题预览截图)

**主题社区集成**:
- 与插件商店集成，支持主题上传下载
- 主题评分和评论系统
- 主题使用统计和推荐

### 5.3 高级定制功能
**组件级主题定制**:
- 针对特定组件的样式覆盖
- 组件状态的细粒度控制
- 动态组件主题切换

**条件主题应用**:
- 基于时间的主题自动切换
- 基于内容类型的主题适配
- 基于用户行为的主题推荐

### 5.4 开发者工具
**主题调试工具**:
- CSS变量检查器
- 主题变更历史记录
- 性能分析和优化建议
- 无障碍性检查工具

**主题开发SDK**:
- 主题开发模板和工具
- 主题打包和发布工具
- 主题测试框架

## 6. 用户体验设计

### 6.1 直观的编辑体验
**所见即所得**:
- 实时预览主题变更效果
- 拖拽式颜色调整
- 快速预设应用
- 撤销/重做操作支持

**智能提示和帮助**:
- 颜色搭配建议
- 对比度警告提示
- 主题命名建议
- 操作向导和教程

### 6.2 无障碍设计
**视觉无障碍**:
- 高对比度主题支持
- 色盲友好的配色检查
- 字体大小和清晰度优化
- 焦点指示清晰

**操作无障碍**:
- 键盘导航支持
- 屏幕阅读器兼容
- 语音主题描述
- 简化操作模式

### 6.3 个性化体验
**智能推荐**:
- 基于使用习惯的主题推荐
- 季节性主题建议
- 工作场景适配主题
- 流行主题趋势展示

**学习系统**:
- 主题使用教程
- 配色基础知识
- 设计原则指导
- 社区最佳实践

## 7. 测试和质量保证

### 7.1 功能测试
**主题功能测试**:
- 主题创建、编辑、删除流程
- 主题导入导出功能
- 主题切换性能测试
- 主题预览准确性验证

**兼容性测试**:
- 不同浏览器的主题效果
- 不同屏幕分辨率适配
- 系统主题模式集成
- 移动设备适配

### 7.2 视觉质量测试
**颜色准确性**:
- 颜色显示一致性测试
- 颜色空间转换准确性
- 不同显示器的颜色校准
- 色盲模拟测试

**可读性测试**:
- 文字对比度检查
- 字体清晰度评估
- 不同光线条件下的可读性
- 长时间使用的视觉疲劳测试

### 7.3 性能测试
**加载性能**:
- 主题切换响应时间
- 大型主题文件加载速度
- 内存使用情况监控
- CPU使用率分析

**渲染性能**:
- 复杂主题的渲染性能
- 动画流畅度测试
- 大量元素的主题应用性能
- 内存泄漏检测

## 8. 后续扩展计划

### 8.1 高级功能
**动态主题**:
- 时间驱动的主题变化
- 天气响应式主题
- 使用情境感知主题
- 情绪感知配色

**协作功能**:
- 团队主题共享
- 主题版本控制
- 多人协作编辑
- 主题评审流程

### 8.2 集成扩展
**外部工具集成**:
- Figma设计稿导入
- Adobe Color集成
- Sketch主题同步
- VS Code主题兼容

**平台扩展**:
- 移动端主题适配
- Web版本主题同步
- 云端主题库
- API开放平台

## 总结

主题定制系统将为用户提供专业级的界面定制能力，不仅支持简单的颜色切换，更提供了完整的视觉设计工具链。通过可视化编辑器、实时预览、智能建议等功能，让每个用户都能轻松创建出符合个人审美和工作需求的专属主题。 