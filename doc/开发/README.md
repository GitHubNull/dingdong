# 开发者文档

面向人类开发者。这里给环境、构建、架构导读与开发约定；**完整命令/事件/限额/DB 字段**
以 [`../ai/`](../ai/README.md) 为准，避免两处维护同一张表。

> 当前版本 1.30.0（2026-11-17）。事实优先级：代码 > `AGENTS.md` > `doc/ai/` > 根 README >
> 本目录 > `doc/使用/`。

## 从哪里开始

| 目标 | 先读 |
|---|---|
| 跑起来 | [快速开始](快速开始.md) |
| 理解整体 | [架构导读](架构导读.md) |
| 改前端 | [前端开发](前端开发.md) + [`../ai/前端模块.md`](../ai/前端模块.md) |
| 改后端 | [后端开发](后端开发.md) + [`../ai/后端模块.md`](../ai/后端模块.md) |
| 工程文件格式 | [工程文件格式](工程文件格式.md) |
| 写插件 | [插件开发](插件开发.md) + [`../ai/插件系统.md`](../ai/插件系统.md) |
| 写插件 UI（Vue/Vite） | [插件 UI 开发](插件UI开发.md) |
| 复用公共 UI 组件 | [UI 组件库](UI组件库.md) |
| 跑测试/过门禁 | [测试与质量](测试与质量.md) |
| 跑性能基准 | [性能基准](性能基准.md)、[perf-shop](perf-shop.md) |
| 看版本与后续 | [路线图](路线图.md) |

## 常用命令

```bash
make install       # pnpm install + cargo fetch
make dev           # Tauri 窗口 + Vite 热更新
make build         # Linux .deb
make verify        # type-check + lint + check-size + test
make fmt           # cargo fmt
```

- 前端包管理只用 pnpm；后端在 `src/backend/` 用 cargo。
- 开发期浏览器调试：`DINGDONG_WEB_DEBUG=1 make dev`，浏览器打开
  `http://localhost:1420`，桥在 `127.0.0.1:1421`。
- 修改后必须通过 `make verify`；涉及打包/后端改动时还要 `make build`。

## 硬约束速览

- 后端只写 `src/backend/`；不重新引入 Go 后端（Go 只用于脚本/插件子进程）。
- 前端不直接 `invoke`，走 `ipcApiService → adapter → tauriApi`；跨组件状态只经 store。
- 公共类型从 `@/services/api` 导入；图标统一用 `dingdong-icons`（`DdIcon` / `ddCompatIcons`）。
- 跨 IPC body 一律 Base64；列表查询不读 body；SQLite 单写线程。
- 单文件行数：全局 500，Rust 400，TS/JS 350，Vue 400（script 200 / style 250）。
- 完整约束与陷阱见根 [`AGENTS.md`](../../AGENTS.md) §6、§8。

## 代码地图

```
src/frontend/src/                 Vue 3 前端
  components/                 布局、请求列表、详情、拦截、重放、设置、目标、日志、插件、流量日志
  composables/                过滤、选择、长按、报文查看、Toast
  stores/                     请求、事件批处理、统计、筛选、Scope、日志、插件、流量日志
  services/api/               adapter 链与 IPC 封装
src/backend/src/       Rust 后端
  commands/                   120 个 Tauri 命令
  proxy/ intercept/ replay/   MITM、拦截、重放
  filter/ filter_script/     高级过滤与 Go 脚本
  scope/ plugin/ logging/    目标域、插件、日志
  db/ cert/ dto/ utils/       数据、证书、IPC 结构、工具
  web_debug/                  仅 debug 的浏览器调试桥
scripts/                      行数门禁与性能基准
tools/perf-shop/              性能测试靶站（子模块）
```
