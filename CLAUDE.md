# CLAUDE.md

> 本文件仅为指针。仓库面向 AI 代理的权威说明是根目录 [AGENTS.md](./AGENTS.md)。
> 两者冲突时，以 AGENTS.md 与代码为准。

## 建议阅读顺序

1. `AGENTS.md` 第 3 节「仓库地图」— 确认改动落在根 `internal/` 与 `frontend/src/`
2. `AGENTS.md` 第 6 节「硬约束」
3. `AGENTS.md` 第 8 节「常见陷阱」
4. `AGENTS.md` 第 9 节「变更工作流」

## 三条最高频硬约束

- Go 逻辑只改根 `internal/`、`app.go`、`main.go`
- 构建只用 `wails build`（或 `make build`），不要用 `go build`
- 前端只用 `pnpm`；图标只用 `@remixicon/vue`；`RequestItem` 只从 `@/types` 导入

## 常用命令

```bash
make dev          # wails dev：前后端热重载
make build        # wails build
make lint         # go fmt + go vet + eslint
make type-check   # vue-tsc --noEmit
```
