# 开发路线图

> 当前实现：**Tauri v2 + Rust** 后端 + Vue 3 前端。本文只记录真实能力与后续方向，
> 不沿用迁移前路线图的完成度标注。

## 已完成（2026-10-26）

| 能力 | 状态 |
|---|---|
| Linux `.deb` 构建与运行 | 已完成，产物 `Dingdong_*_amd64.deb`（版本号以 `tauri.conf.json` 为准） |
| HTTP/HTTPS MITM 抓包 | 已完成，复用 RSA 根 CA，按域名签发 ECDSA 叶证书 |
| 历史列表/详情 | 已完成，请求/响应 headers、正文、状态、时长、大小可读 |
| 大响应与二进制渲染 | 已完成，2.4MB 图片可预览 |
| 实时事件与性能 | 已完成，事件 50ms 批处理、列表分页、300+ 请求压测通过 |
| 拦截队列 | 已完成，forward/drop/modify、30s 超时自动放行、队列事件 |
| 重放器 | 已完成，请求编辑/发送、响应展示、历史持久化 |
| 证书管理 | 已完成，信息/指纹/下载页/一键安装（Linux 实测） |
| 旧数据迁移 | 已完成，首启导入 179 请求/138 响应与旧 CA，时间戳归一化 |
| 代码规模门禁 | 已完成，基线为空，`make check-size` 通过 |
| 旧后端清理 | 已完成，仓库只保留 Rust/Tauri 后端 |

## 后续候选

| 方向 | 说明 |
|---|---|
| WebSocket 抓包 | 后端实现 WS 帧捕获与历史，复用现有前端面板 |
| 项目管理 | 暴露项目 CRUD，支持多项目隔离请求 |
| 导入/导出 | HAR、`.pproj` 项目文件 |
| 批量重放/session | sequential / parallel / burst 模式与 UI 绑定 |
| 上游 HTTP/2 | 评估 hudsucker 升级或自定义 connector |
| 证书安装跨平台验证 | Windows/macOS 真机测试，补安装包 |
| 系统指标 | 接入进程内存/CPU 采样后重新加回顶部状态栏（当前已移除占位显示） |

## 质量门禁

```bash
make verify        # type-check + lint + check-size + test
make build         # pnpm tauri build --bundles deb
```

单文件硬上限：全局 500 行；Rust ≤400、TS/JS ≤350、Vue ≤400（script ≤200、style ≤250）、
CSS ≤400、SQL/配置 ≤300；`scripts/file-length-baseline.json` 必须为空。

## 相关文档

- [ARCHITECTURE_SUMMARY.md](ARCHITECTURE_SUMMARY.md)
- [QUICK_START.md](QUICK_START.md)
- [AGENTS.md](../AGENTS.md)
- [legacy/](legacy/)：迁移前历史资料
