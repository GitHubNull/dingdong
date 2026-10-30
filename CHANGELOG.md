# Changelog

本项目的所有显著变更记录在此文件。格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

## [1.3.0] - 2026-10-31

### Added

- 代理支持同时监听多个地址/端口：顶部状态栏新增左右结构监听控件（端口辉光灯 + 单一按钮），
  单击启停、长按（或右键 / Shift+Enter）打开监听配置弹窗，可增删多条 `host:port`。
- 监听配置持久化到 `app_data_dir()/config/proxy.json`，桌面端与浏览器调试桥共享；
  运行中保存会立即重启全部监听，新配置启动失败自动恢复旧配置。
- 新增 `get_proxy_config`、`save_proxy_listeners` 命令，调试桥白名单同步扩展至 26 个。
- 请求表格新增页脚工具：导出当前页为 XLSX（全部或选中行）、当前页表格截图
  （另存 PNG / 复制到系统剪贴板）。
- 请求表格新增「弹窗查看表格」：大窗口展示过滤结果，自带搜索过滤（URL/方法/主机/状态/
  内容类型/时间/大小）、列配置与独立分页；表头左侧提供序号列与多选开关，头部可切换全屏
  （贴合窗口视口）与还原；页脚可导出本页全部或选中行的 XLSX，并支持表格截图（另存/剪贴板）；
  点击表格单元格只同步主列表选中项，弹窗仅通过关闭按钮退出。
- 新增 `write_binary_file` 命令，`save_file_dialog` 支持自定义 filters；
  桌面端集成 `tauri-plugin-clipboard-manager` 写入 PNG 剪贴板。

### Changed

- 顶部 HTTP 统计只显示总数/成功/失败数字，详情改为悬停提示；移除「已停止」徽标与端点徽标。
- 顶部状态栏移除内存与时间占位显示（内存采样尚未接入，后续按需加回）。
- 左右侧栏收放按钮移至顶部状态栏左右两端，侧栏可完全收起（不再有 40px/20px 悬停箭头档位）；
  状态栏收起按钮移至底部工具栏最右端，顶部可完全收起，收起后不再悬浮恢复箭头。
- 右侧工具栏移除「代理控制」区（启停、端口输入、代理设置），代理启停统一由顶部控件承载。
- 请求表格「多选」开关从右侧操作区移到左侧头部按钮组，紧跟序号列开关。
- `DINGDONG_PROXY_PORT` 自动开启时临时单端口监听 `0.0.0.0:<port>`，不再改写监听配置。
- 列配置弹窗移除与快速配置重复的「显示模式」单选区；「快速配置」上移至弹窗顶部，
  并高亮当前勾选命中的预设。

### Fixed

- 监听配置弹窗中端口输入被自动转为数字后保存抛错（`draft.port.trim`），导致「保存并应用」
  无响应。
- 列可见性配置启动时被强制重置为全部字段、且表格按窗口宽度丢弃已启用列，导致快速配置保存后
  「不生效」；现按保存的配置完整渲染，超出宽度改为横向滚动。

## [1.2.0] - 2026-10-29

### Added

- 报文显示区重构：请求/响应各自独立的显示模式标签页（请求为原始/美化/十六进制，响应另含渲染）；
  内容可美化（JSON/XML）时默认「美化」，否则「原始」，永不自动渲染。
- 报文显示区底部整行查找栏：设置齿轮在左，可配置正则/区分大小写/自动滚动，并提供「字体设置」入口；
  搜索框自适应宽度并带清除按钮，每个报文区独立搜索。
- 请求列表新增多选开关（默认隐藏勾选列，开启后支持表头全选/半选并联动批量删除、发送到重放器）
  与序号列显示开关，均位于表格头部。
- 顶部状态栏可收起（收起后顶部中央悬浮箭头恢复），左右侧栏支持三档宽度循环
  （展开 250px / 收起 40px / 贴边 20px，贴边档仅露出半个切换箭头）。
- 列配置必选字段精简为「序列」「URL」，「极简模式」预设仅显示这两列。

### Changed

- HTTP 历史面板布局切换组移到报文工具栏右侧，并与面板头部切换组复用同一组件（图标、顺序一致）。
- 报文元信息行统一承载行号/字体/复制/下载操作，移除各视图重复的工具栏与字体弹窗；
  未选中报文时也完整渲染报文显示区并显示无数据占位。
- 请求列表「清空历史/重置序号/调试元数据」移入表格头部左侧，未选中时不再占用独立工具栏行。
- 工具栏图标按钮去文字标签保留悬停提示，表格表头序号列改为 `#`；
  GButton/GInput/GSelect/GSearchInput 等基础控件与过滤区、拦截面板头部、菜单工具栏统一紧凑样式。

### Fixed

- 表格勾选/全选未同步到应用选择集合（已选计数、批量删除、发送到重放器均不生效）。
- 列可见性配置对表格列不生效。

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

[Unreleased]: https://github.com/GitHubNull/dingdong/compare/v1.3.0...HEAD
[1.3.0]: https://github.com/GitHubNull/dingdong/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/GitHubNull/dingdong/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/GitHubNull/dingdong/compare/f57eadb...v1.1.0
[1.0.0]: https://github.com/GitHubNull/dingdong/tree/f57eadbae28d0fa0eb75ec08e51945cb617180d6
