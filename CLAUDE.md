# CLAUDE.md

> 本文件仅为指针。仓库面向 AI 编码代理的权威说明是根目录 [AGENTS.md](./AGENTS.md)。

## 建议阅读顺序

1. [AGENTS.md](./AGENTS.md) — 项目定位、技术栈、仓库地图、命令、硬约束
2. [docs/ARCHITECTURE_SUMMARY.md](./docs/ARCHITECTURE_SUMMARY.md) — 架构、模块、IPC 契约
3. [docs/QUICK_START.md](./docs/QUICK_START.md) — 开发与验收命令
4. [README.md](./README.md) — 面向用户的安装/证书/FAQ

## 最高频硬约束

- 后端只写 `frontend/src-tauri/`；仓库没有 Go 后端
- 构建只用 Tauri（`pnpm tauri build --bundles deb`）
- 前端只用 `pnpm`；图标只用 `@remixicon/vue`；类型从 `@/types` / `@/services/api` 导入
- 代码规模：全局 ≤500 行/文件；Rust ≤400、TS ≤350、Vue ≤400；源码超限必须拆分，Markdown 超 500 行仅警告不阻断；`make check-size` 基线必须为空

## 常用命令

```bash
make dev          # pnpm tauri dev
make build        # pnpm tauri build --bundles deb
make lint         # cargo fmt/clippy + eslint
make type-check   # vue-tsc --noEmit
make check-size   # 代码规模门禁
make verify       # 全量门禁
```
