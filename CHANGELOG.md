# Changelog

本项目的所有显著变更记录在此文件。格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

## [1.1.0] - 2026-10-26

### Added

- 新增 `make bench-shop` 电商靶站性能基准：以 `tools/perf-shop` 为目标的混合真实
  负载（商品列表/详情/搜索、SPA、图片/资产、少量下单），HTTP 与 HTTPS 双 profile
  同轮对比，HTTPS 走完整 MITM TLS 链路并输出 TLS 开销比。
- 基准阈值回归机制：`--mode record` 以实测中位数落盘判定阈值，check 模式按阈值
  自动判定 PASS/FAIL。
- 新增 `docs/performance/` 性能报告存档区（索引 + 首版基线报告
  `reports/2026-10-26-v1`），后续版本报告持续归档于此。

## [1.0.0] - 2026-10-26

首个带版本号的正式版本，完成 Go/Wails 到 Rust/Tauri 的完整迁移并定名**叮咚 (Dingdong)**。

### Added

- Rust/Tauri v2 后端：`hudsucker` MITM 代理流量捕获，SQLite（rusqlite + WAL，单写线程）落库。
- 拦截队列与请求重放服务。
- CA 证书管理：复用 RSA 根 CA、按域名签发 ECDSA 叶证书，支持 Linux/macOS/Windows 安装。
- 旧数据导入：迁移 `goditing` 历史抓包数据与既有 CA（源库只读）。
- 自定义上游 CA 信任（`DINGDONG_UPSTREAM_CA`），支持抓 HTTPS 自签名测试目标。
- 自动化 HTTP 代理抓包 E2E 测试（`cargo test`，30 项）。
- `make bench` 合成源站吞吐基准（500 RPS 口径）。
- `tools/perf-shop` 电商性能靶站子模块（独立仓库 GitHubNull/dingdong-perf-shop）。

### Changed

- 产品品牌定名叮咚（Dingdong），应用图标刷新。
- 前端历史列表分页，去除全量 localStorage 缓存。
- 代码规模门禁：单文件行数硬上限并配套拆分重构。

### Fixed

- Linux 下 certutil 帮助命令非零退出时 NSS 信任安装失败的问题。
- 打包产物 UI 验收缺口补齐。

### Removed

- 移除旧 Go/Wails 后端，Rust/Tauri 为唯一实现。
- 清理遗留 IPC 与前端无用代码。

[Unreleased]: https://github.com/GitHubNull/dingdong/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/GitHubNull/dingdong/compare/f57eadb...v1.1.0
[1.0.0]: https://github.com/GitHubNull/dingdong/tree/f57eadbae28d0fa0eb75ec08e51945cb617180d6
