# 叮咚 (Goditing)

跨平台 HTTP(S) 代理抓包、拦截与重放的安全测试桌面工具，面向**已获授权**的目标使用。

- 后端：Tauri v2 + Rust（MITM 代理、SQLite、拦截、重放）
- 前端：Vue 3 + TypeScript + Vite + Tailwind CSS
- 平台：Linux（本次实测打包 `.deb`）；Windows/macOS 代码已按平台实现，未产出安装包

## 功能

- HTTP/HTTPS MITM 抓包，复用应用自有根 CA 动态签发站点证书
- 实时请求/响应列表、请求/响应详情（原始/美化/十六进制/渲染视图）
- 分页、URL/方法/主机/状态过滤、列配置、备注与颜色标记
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

前置：Rust 1.9x、Node 18+、pnpm 10、webkit2gtk-4.1 / libsoup-3 / GTK3 开发库。

```bash
make install                 # pnpm install + cargo fetch
make dev                     # pnpm tauri dev（窗口 + Vite 热更新）
make build                   # pnpm tauri build --bundles deb
```

产物：`frontend/src-tauri/target/release/bundle/deb/Goditing_1.0.0_amd64.deb`。

```bash
sudo dpkg -i Goditing_1.0.0_amd64.deb
goditing
```

也可直接解包运行：

```bash
dpkg-deb -x Goditing_1.0.0_amd64.deb /tmp/goditing
/tmp/goditing/usr/bin/goditing
```

## 使用

1. 启动应用，代理默认监听 `0.0.0.0:8888`（可在右侧工具栏或设置页启停/改端口）。
2. 浏览器或终端配置 HTTP/HTTPS 代理为 `127.0.0.1:8888`。
3. 打开「设置 → 证书管理」：
   - 点击「浏览器下载证书」会打开 `http://goditing/` 并下载 `goditing-ca.crt`；
   - 点击「安装到系统信任存储」自动写入系统 CA 与浏览器 NSS 用户库（Linux 需要系统授权）。
4. 访问目标站点，请求应实时出现在「HTTP 历史」；选中后可查看请求/响应正文。
5. 需要篡改时打开「拦截」开关，命中请求会进入队列；可转发原始、转发修改或丢弃。
6. 右键请求选择「发送到重放器」，在「重放」页编辑并发送。

> Linux 上双击 `.crt` 只会打开查看器，不会导入信任存储，请使用应用内一键安装。
> Firefox 使用独立证书库，需要在浏览器设置中手动导入。

## 数据与路径

| 内容 | 路径 |
|---|---|
| 数据库 | Tauri `app_data_dir()/data/goditing.db`（Linux 默认 `~/.local/share/com.goditing.desktop/data/goditing.db`） |
| 根 CA | `app_data_dir()/certs/ca.crt`、`ca.key` |
| 日志 | 运行输出（stderr） |

环境变量：

| 变量 | 作用 |
|---|---|
| `GODITING_DATA_DIR` | 覆盖应用数据目录 |
| `GODITING_LEGACY_DIR` | 指定旧版数据目录，用于首次导入数据库/证书 |
| `GODITING_AUTOSTART_PROXY=1` | 启动后自动开启代理（自动化验收用） |
| `GODITING_PROXY_PORT=8899` | 指定自动开启端口 |
| `GODITING_AUTOSTART_INTERCEPT=1` | 启动后自动开启拦截 |

旧库导入仅在目标数据库不存在时执行一次；源库只读，时间戳会归一化为 RFC3339。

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
make test          # cargo test + vitest（无测试文件时通过）
make check-size    # 单文件行数门禁
make verify        # type-check + lint + check-size + test
```

代码规模硬上限：全局 **500 行/文件**；Rust ≤400、TS/JS ≤350、Vue ≤400（`<script setup>` ≤200、`<style>` ≤250）、CSS ≤400、SQL/配置 ≤300。`scripts/file-length-baseline.json` 必须保持为空，超限必须拆分。

## 已知限制

- WebSocket 抓包：前端保留面板，后端未实现。
- 上游连接强制 HTTP/1.1（客户端到代理可使用 HTTP/2），请求/响应全量缓冲后转发。
- 项目管理 CRUD、HAR/项目文件导入导出、批量重放/session 模式未暴露。
- Windows/macOS 证书安装代码已实现但未在真机验证；本次只交付 Linux `.deb`。
- 主界面内存指标暂显示 0 MB（未接入进程内存采样）。

## 文档

- [AGENTS.md](AGENTS.md)：仓库权威说明、目录地图、硬约束、变更流程
- [docs/ARCHITECTURE_SUMMARY.md](docs/ARCHITECTURE_SUMMARY.md)：架构与数据流
- [docs/QUICK_START.md](docs/QUICK_START.md)：开发与验收快速上手
- [docs/development-roadmap.md](docs/development-roadmap.md)：当前能力与后续路线
- [docs/legacy/](docs/legacy/)：迁移前历史资料（仅供参考）

## 许可证

本项目仅供学习和研究使用，请仅用于已获授权的安全测试。
