# 叮咚 (Dingdong)

跨平台 HTTP(S) 代理抓包、拦截与重放的安全测试桌面工具，面向**已获授权**的目标使用。

- 后端：Tauri v2 + Rust（MITM 代理、SQLite、拦截、重放）
- 前端：Vue 3 + TypeScript + Vite + Tailwind CSS
- 平台：Linux（本次实测打包 `.deb`）；Windows/macOS 代码已按平台实现，未产出安装包

## 功能

- HTTP/HTTPS MITM 抓包，复用应用自有根 CA 动态签发站点证书
- 实时请求/响应列表、请求/响应详情（原始/美化/十六进制/渲染视图）
- 分页、URL/方法/主机/状态过滤、列配置、备注与颜色标记
- 高级过滤弹窗：响应/参数/MIME/状态范围/扩展名/备注/颜色/监听端口，以及正则、正反向正文搜索；
  「过滤设置」与「Go 脚本」按当前页签互斥生效
- 独立「目标 → 目标域」页面：Include/Exclude、子域、高级协议/主机或 IP 范围/端口/路径规则
- Go 脚本过滤与脚本库：`func matches(item *HistoryItem) bool`，CodeMirror 高亮与字段补全、
  单条快速启停、编译缓存、取消与失败重试
- 表格工具：当前页导出 XLSX（全部或选中行）、当前页表格截图（另存 PNG / 复制到剪贴板）、
  大窗口表格概览（自带搜索过滤、列配置、序号列/多选开关、全屏切换、分页与本页导出/截图）
- 拦截队列：Forward / Drop / Modify 请求与响应，30 秒未处理自动放行
- 重放器：编辑并重发请求，保存重放历史与响应
- 证书管理：查看 CA 信息、浏览器下载、一键安装到系统/NSS 信任存储、打开帮助页
- 历史数据导入：首次启动自动从旧版数据目录导入数据库与证书，并规范化时间戳

## 技术栈

| 层 | 选型 |
|---|---|
| 桌面框架 | Tauri v2 |
| 后端 | Rust 1.97，MITM 代理 `hudsucker 0.25` |
| 前端 | Vue 3.3、TypeScript ~5.1.6、Vite 4 |
| UI / 状态 | Tailwind CSS 3.4、Pinia 2.1、`@remixicon/vue` |
| 存储 | SQLite（`rusqlite` bundled，WAL，单写线程） |
| TLS | `rustls` + `rcgen`（复用现有 RSA 根 CA，按域名签发 ECDSA 叶证书） |
| 重放 | `reqwest`（rustls） |

## 构建与运行

前置：Rust 1.97、Node 18+、pnpm 10、webkit2gtk-4.1 / libsoup-3 / GTK3 开发库。
使用 Go 脚本过滤时，运行环境还需 Go 1.20+；脚本仅使用标准库，构建时禁止联网下载依赖。

```bash
make install                 # pnpm install + cargo fetch
make dev                     # pnpm tauri dev（窗口 + Vite 热更新）
make build                   # pnpm tauri build --bundles deb
```

产物：`frontend/src-tauri/target/release/bundle/deb/Dingdong_*_amd64.deb`
（文件名含版本号，以 `frontend/src-tauri/tauri.conf.json` 为准）。

```bash
sudo dpkg -i frontend/src-tauri/target/release/bundle/deb/Dingdong_*_amd64.deb
dingdong
```

也可直接解包运行：

```bash
dpkg-deb -x frontend/src-tauri/target/release/bundle/deb/Dingdong_*_amd64.deb /tmp/dingdong
/tmp/dingdong/usr/bin/dingdong
```

## 使用

1. 启动应用，默认监听 `0.0.0.0:8888`。顶部状态栏的端口灯右侧按钮**单击启停监听**，
   **长按（或右键 / Shift+Enter）**打开监听配置，可添加多条监听地址与端口（如
   `0.0.0.0:8888` + `127.0.0.1:8889`）；运行中保存会立即重启全部监听，失败自动恢复旧配置。
2. 浏览器或终端配置 HTTP/HTTPS 代理为 `127.0.0.1:8888`（或你配置的其他端口）。
3. 打开「设置 → 证书管理」：
   - 点击「浏览器下载证书」会打开 `http://dingdong/` 并下载 `dingdong-ca.crt`；
   - 点击「安装到系统信任存储」自动写入系统 CA 与浏览器 NSS 用户库（Linux 需要系统授权）。
4. 访问目标站点，请求应实时出现在「HTTP 历史」；选中后可查看请求/响应正文。
   底部左侧可导出当前页为 XLSX、截图当前页表格；表格头部右侧的表格按钮可打开
   带搜索过滤的大窗口概览。
5. 点击「高级过滤」，在当前「过滤设置」或「Go 脚本」页签点击「应用」，只启用该模式；弹窗外
   快速条件仍会继续生效。Go 页支持高亮、`item.` 字段补全、新建、文件/库载入、保存和快速启停，
   脚本签名是 `func matches(item *HistoryItem) bool`。全部停用时不过滤 Go；过滤仅覆盖当前已加载
   历史，页脚显示远程更新、待评估和失败数量。Go 脚本以当前用户权限运行，不是沙箱，只能运行受信任源码。
6. 底部进入「目标 → 目标域」，维护 Include/Exclude 规则并显式保存。Scope 只用于历史
   in-scope 过滤和脚本 `InScope`，不会阻止抓包、拦截或重放。
7. 需要篡改时打开「拦截」开关，命中请求会进入队列；可转发原始、转发修改或丢弃。
8. 右键请求选择「发送到重放器」，在「重放」页编辑并发送。

> Linux 上双击 `.crt` 只会打开查看器，不会导入信任存储，请使用应用内一键安装。
> Firefox 使用独立证书库，需要在浏览器设置中手动导入。

## 数据与路径

| 内容 | 路径 |
|---|---|
| 数据库 | Tauri `app_data_dir()/data/dingdong.db`（Linux 默认 `~/.local/share/com.dingdong.desktop/data/dingdong.db`） |
| 根 CA | `app_data_dir()/certs/ca.crt`、`ca.key` |
| 监听配置 | `app_data_dir()/config/proxy.json`（多条监听地址/端口） |
| 目标域 | `app_data_dir()/config/scope.json` |
| 脚本库/编译缓存 | `app_data_dir()/config/request-filter-scripts.json`、`filter-script-cache/` |
| 日志 | 运行输出（stderr） |

环境变量：

| 变量 | 作用 |
|---|---|
| `DINGDONG_DATA_DIR` | 覆盖应用数据目录 |
| `DINGDONG_LEGACY_DIR` | 指定旧版数据目录，用于首次导入数据库/证书 |
| `DINGDONG_AUTOSTART_PROXY=1` | 启动后自动开启代理（自动化验收用） |
| `DINGDONG_PROXY_PORT=8899` | 自动开启时临时只监听 `0.0.0.0:8899`，不改写监听配置 |
| `DINGDONG_AUTOSTART_INTERCEPT=1` | 启动后自动开启拦截 |

旧库导入仅在目标数据库不存在时执行一次；源库只读，时间戳会归一化为 RFC3339。
从旧品牌版本升级时，首次启动会自动查找同级 `com.goditing.desktop` 数据目录并迁移
`data/goditing.db` 与根 CA，既有证书信任无需重新安装；浏览器本地设置键也会自动迁移。

## 项目结构

```
frontend/
├─ src/                         # Vue 3 前端
│  ├─ components/               # 布局、请求列表、详情视图、拦截、重放、设置
│  ├─ services/api/             # tauriApi / tauriAdapter / ipcApiService
│  ├─ stores/                   # Pinia 风格响应式 store（事件批处理、分页）
│  └─ utils/                    # HTTP 报文、编码、cURL、过滤
└─ src-tauri/
   ├─ src/
   │  ├─ commands/              # Tauri 命令（代理/请求/拦截/重放/证书/系统）
   │  ├─ proxy/                 # hudsucker MITM、CA authority、handler
   │  ├─ intercept/             # 队列、规则、DTO
   │  ├─ replay/                # 重放与历史
   │  ├─ filter/                # 高级搜索、Scope 与 Go 过滤编排
   │  ├─ filter_script/         # Go runner、编译缓存与脚本库
   │  ├─ scope/                 # 目标域配置、匹配与 DNS 缓存
   │  ├─ db/                    # schema、单写线程、查询、旧库导入
   │  └─ cert/                  # CA 加载/生成、证书信息、平台安装
   ├─ capabilities/default.json
   └─ tauri.conf.json
```

## 开发与质量门禁

```bash
make dev           # Tauri 开发模式
make type-check    # vue-tsc --noEmit
make lint          # cargo fmt --check + clippy -D warnings + eslint
make test          # cargo test + vitest
make check-size    # 单文件行数门禁
make verify        # type-check + lint + check-size + test
```

代码规模硬上限（源码文件）：全局 **500 行/文件**；Rust ≤400、TS/JS ≤350、Vue ≤400（`<script setup>` ≤200、`<style>` ≤250）、CSS ≤400、SQL/配置 ≤300。源码超限必须拆分；Markdown 超过 500 行仅触发 `make check-size` 警告，不阻断构建。`scripts/file-length-baseline.json` 必须保持为空。

应用图标源文件为 `frontend/src-tauri/icons/source.svg`，修改后重新生成平台图标：

```bash
cd frontend
rsvg-convert -w 1024 -h 1024 src-tauri/icons/source.svg -o src-tauri/icons/source.png
pnpm tauri icon src-tauri/icons/source.png
```

## 代理端到端吞吐基准

```bash
make build
DISPLAY=:0 make bench-quick   # 5s 冒烟
DISPLAY=:0 make bench         # 3 次正式运行，取中位数
```

默认口径：端到端 HTTP/1.1 keep-alive、64 并发、1KB 响应、3 秒预热 + 15 秒测量，
包含代理抓包、SQLite 落库与 Tauri 事件。PASS 条件为成功 RPS ≥ 500、错误率 ≤ 0.1%、
请求落库率 ≥ 99.9%、响应写入追平且日志无持久化错误。需要可用的 X11 显示；
无头环境可用 Xephyr。结果写入 `.tmp/bench/bench-*/summary.json`，脚本默认使用隔离数据目录和空闲端口，
不会改动现有数据库。HTTPS 不在本次达标口径内。

## 已知限制

- WebSocket 抓包：前端保留面板，后端未实现。
- 上游连接强制 HTTP/1.1（客户端到代理可使用 HTTP/2），请求/响应全量缓冲后转发。
- 项目管理 CRUD、HAR/项目文件导入导出、批量重放/session 模式未暴露。
- 高级过滤只覆盖当前已加载历史，不是全库分页查询；Go 脚本受信任且非沙箱。
- Windows/macOS 证书安装代码已实现但未在真机验证；本次只交付 Linux `.deb`。
- 顶部状态栏暂不显示内存/时间指标（内存采样未接入，后续按需加回）。

## 文档

- [AGENTS.md](AGENTS.md)：仓库权威说明、目录地图、硬约束、变更流程
- [docs/ARCHITECTURE_SUMMARY.md](docs/ARCHITECTURE_SUMMARY.md)：架构与数据流
- [docs/QUICK_START.md](docs/QUICK_START.md)：开发与验收快速上手
- [docs/development-roadmap.md](docs/development-roadmap.md)：当前能力与后续路线
- [docs/PERF_SHOP.md](docs/PERF_SHOP.md)：perf-shop 电商靶站使用说明（性能测试用）
- [docs/performance/](docs/performance/)：代理性能基线报告存档
- [CHANGELOG.md](CHANGELOG.md)：版本历史
- [docs/legacy/](docs/legacy/)：迁移前历史资料（仅供参考，索引见 [docs/legacy/README.md](docs/legacy/README.md)）

## 许可证

本项目仅供学习和研究使用，请仅用于已获授权的安全测试。
