# docs/legacy/ 历史资料索引

本目录归档迁移前（Go/Wails 时代，旧品牌 goditing）的设计与需求文档。所有文件均为
**冻结状态**：仅供了解历史行为与设计意图，禁止依据本文继续开发或新增功能，
不得作为当前 Rust/Tauri 实现的依据。当前实现一律以根目录 `AGENTS.md` 与代码为准。

正文保持原样：其中的 Go/Wails 技术栈、goditing 品牌、旧端口与旧路径描述均属历史
事实。多数文件超过 300 行，这是历史资料原貌；行数门禁对 Markdown 仅警告、不失败
（`scripts/file-length-limits.json` 中 `markdownBlocking: false`），因此刻意不拆分、
不重构这些文档。

## 顶层设计文档

| 文档 | 内容 |
|---|---|
| [rust-tauri-migration.md](rust-tauri-migration.md) | Rust + Tauri 迁移事实源（历史归档） |
| [project-management-design.md](project-management-design.md) | 项目管理系统设计文档 |
| [plugin-system-design.md](plugin-system-design.md) | 插件系统设计文档 |
| [REFACTORING_GUIDE.md](REFACTORING_GUIDE.md) | Goditing 项目模块化重构指南 |
| [tailwindcss-component-refactor-plan.md](tailwindcss-component-refactor-plan.md) | TailwindCSS 组件重构改造计划 |
| [PHASE2_COMPLETION_PLAN.md](PHASE2_COMPLETION_PLAN.md) | Phase 2 完成计划 |

## requirements/ 需求与开发指南

| 文档 | 内容 |
|---|---|
| [requirements/README.md](requirements/README.md) | 需求说明书总览 |
| [requirements/overall-requirements.md](requirements/overall-requirements.md) | 整体需求说明（HTTP(S)+WebSocket 代理抓包重放工具） |
| [requirements/feature-additions-summary.md](requirements/feature-additions-summary.md) | 新增功能特性总结 |
| [requirements/IMPROVEMENTS_NEEDED.md](requirements/IMPROVEMENTS_NEEDED.md) | 项目需求改进建议（精简版） |
| [requirements/backend/README.md](requirements/backend/README.md) | 后端需求说明（Golang 代理服务） |
| [requirements/backend/proxy-requirements.md](requirements/backend/proxy-requirements.md) | 后端代理服务需求说明 |
| [requirements/backend/certificate-simple.md](requirements/backend/certificate-simple.md) | 简化的证书管理需求 |
| [requirements/backend/development-guide.md](requirements/backend/development-guide.md) | 后端开发指南 |
| [requirements/frontend/README.md](requirements/frontend/README.md) | 前端需求说明（Electron + Vue3 + 自定义 UI 组件） |
| [requirements/frontend/ui-requirements.md](requirements/frontend/ui-requirements.md) | 前端用户界面需求说明 |
| [requirements/frontend/shortcut-requirements.md](requirements/frontend/shortcut-requirements.md) | 快捷键配置系统需求说明 |
| [requirements/frontend/theme-customization-requirements.md](requirements/frontend/theme-customization-requirements.md) | 主题定制系统需求说明 |
| [requirements/frontend/plugin-store-requirements.md](requirements/frontend/plugin-store-requirements.md) | 插件商店需求说明 |
| [requirements/frontend/development-guide.md](requirements/frontend/development-guide.md) | 前端开发指南 |
