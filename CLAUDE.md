# CLAUDE.md

> 本文件仅为指针。仓库面向 AI 代理的权威说明是根目录 [AGENTS.md](./AGENTS.md)，迁移唯一事实源是 [docs/rust-tauri-migration.md](./docs/rust-tauri-migration.md)。
> 本仓库正在从 Wails v2 + Go 迁移到 Tauri v2 + Rust；旧 Go/Wails 代码只作行为参考，禁止续写。

## 建议阅读顺序

1. `docs/rust-tauri-migration.md` — 使命、事实优先级、阶段、契约、禁区
2. `AGENTS.md` 第 4 节「仓库地图」— 目标路径 vs 冻结的旧实现
3. `AGENTS.md` 第 8 节「硬约束」（含单文件 ≤500 行与分语言限制）
4. `AGENTS.md` 第 9 节「常见陷阱」
5. `AGENTS.md` 第 10 节「变更工作流」

## 四条最高频硬约束

- 新后端代码只写 `frontend/src-tauri/`；不要在 Go/Wails 侧新增功能
- 构建只用 Tauri（`pnpm tauri build --bundles deb`）；不要用 `go build`
- 前端只用 `pnpm`；图标只用 `@remixicon/vue`；`RequestItem` 只从 `@/types` 导入
- 代码规模：全局 ≤500 行/文件；Rust ≤400、TS ≤350、Vue ≤400；`make check-size` 最终基线为空

## 常用命令（Phase 2 起启用）

```bash
make dev          # pnpm tauri dev
make build        # pnpm tauri build --bundles deb
make lint         # cargo fmt/clippy + eslint
make type-check   # vue-tsc --noEmit
make check-size   # 代码规模门禁
make verify       # 全量门禁
```
