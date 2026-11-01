# 快速开始 - 叮咚 (Dingdong)

本仓库当前实现为 **Tauri v2 + Rust** 后端 + Vue 3 前端。以下命令均在仓库根目录执行。

## 1. 环境准备

```bash
rustc --version          # 1.86+（已在 1.97.1 验证）
node --version           # 18+
pnpm --version           # 10.x
go version               # 1.20+（仅 Go 脚本过滤需要）
pkg-config --modversion webkit2gtk-4.1
```

Linux 还需要 GTK3、libsoup-3、webkit2gtk-4.1 开发库；打包 `.deb` 需要 `dpkg-deb`。
Go 脚本只使用标准库，构建与运行均禁止联网拉取依赖，因此无需额外 `go get`。

## 2. 安装与启动

```bash
make install             # pnpm install + cargo fetch
make dev                 # Tauri 窗口 + Vite 热更新
```

开发时使用普通浏览器调试完整 UI（Tauri 窗口也会同时启动）：

```bash
DINGDONG_WEB_DEBUG=1 make dev
# 浏览器打开 http://localhost:1420
```

此模式额外在 `127.0.0.1:1421` 启动命令/事件桥，可通过 `DINGDONG_WEB_DEBUG_PORT`
修改端口。服务每次启动生成随机 token，只允许本机 loopback 与 Vite 页面 Origin；release
构建不编译、不启动该服务，设置同名环境变量也不能开启。未设置 `DINGDONG_WEB_DEBUG=1`
时，浏览器中的 Vite 页面没有后端数据通道。

仅调试前端静态界面：

```bash
cd frontend
pnpm run dev             # http://localhost:1420（无 Rust 后端，接口会失败）
```

## 3. 打包与运行

```bash
make build               # pnpm tauri build --bundles deb
sudo dpkg -i frontend/src-tauri/target/release/bundle/deb/Dingdong_*_amd64.deb
dingdong
```

产物文件名含版本号（当前为 `Dingdong_1.7.0_amd64.deb`），实际以
`frontend/src-tauri/tauri.conf.json` 为准。

不安装直接解包运行：

```bash
dpkg-deb -x frontend/src-tauri/target/release/bundle/deb/Dingdong_*_amd64.deb /tmp/dingdong
/tmp/dingdong/usr/bin/dingdong
```

## 4. 首次抓包

1. 应用启动后默认监听 `0.0.0.0:8888`。顶部端口灯右侧按钮单击启停监听；长按（或右键 /
   Shift+Enter）打开监听配置，可添加多条监听地址/端口，运行中保存会立即重启全部监听。
2. 安装 CA：设置 → 证书管理 → 安装到系统信任存储；或点击「浏览器下载证书」打开
   `http://dingdong/` 下载。
3. 客户端代理设置为 `127.0.0.1:8888`（或监听配置中的其他端口）。
4. 访问 HTTP/HTTPS 站点，请求会实时出现在「HTTP 历史」。
5. 单击请求查看详情；双击表格行打开「HTTP 报文详情」弹窗。页脚可导出当前页 XLSX、
   截图当前页表格；表头的表格按钮打开带搜索过滤的大窗口概览。
6. 右键请求可发送到重放器；在「十六进制」视图中双击字节可编辑报文（含二进制正文），随后重发。

Linux 上双击 `.crt` 不会写入信任存储；Chrome/Edge 使用 NSS 用户库，应用会自动导入。
Firefox 需要在其设置中手动导入。

## 5. 开发命令

```bash
make fmt                 # cargo fmt
make type-check          # vue-tsc --noEmit
make lint                # cargo fmt --check + clippy -D warnings + eslint
make test                # cargo test + vitest
make check-size          # 单文件行数门禁（基线必须为空）
make verify              # type-check + lint + check-size + test
```

前端命令必须在 `frontend/` 下用 pnpm；后端在 `frontend/src-tauri/` 下用 cargo。

## 6. 数据目录

| 内容 | 位置 |
|---|---|
| SQLite | `~/.local/share/com.dingdong.desktop/data/dingdong.db`（Linux 默认） |
| CA | `~/.local/share/com.dingdong.desktop/certs/ca.crt` / `ca.key` |
| 监听配置 | `~/.local/share/com.dingdong.desktop/config/proxy.json` |
| 目标域 | `~/.local/share/com.dingdong.desktop/config/scope.json` |
| 脚本库 | `~/.local/share/com.dingdong.desktop/config/request-filter-scripts.json` |
| 脚本编译缓存 | `~/.local/share/com.dingdong.desktop/config/filter-script-cache/` |
| 日志 | stderr；`logs/` 目录会创建但当前未使用 |

可用 `DINGDONG_DATA_DIR` 覆盖数据目录；`DINGDONG_LEGACY_DIR` 指定旧版数据用于首次导入。
旧库只在目标数据库不存在时导入，且只复制数据库与 CA 两个文件（`certs/ca.crt`、`ca.key`），
源库只读。每次启动都会补齐 schema 列、回填派生字段并归一化时间戳，大库首次启动可能较慢。
旧品牌版本的默认数据目录 `~/.local/share/com.goditing.desktop` 会被自动识别，数据库与 CA
一并迁移；浏览器 `localStorage` 的旧键也会迁移。

## 7. 无 UI/打包验收

```bash
XDG_DATA_HOME=/tmp/dingdong-accept \
DINGDONG_LEGACY_DIR=/path/to/legacy-repo \
DINGDONG_AUTOSTART_PROXY=1 \
DINGDONG_PROXY_PORT=8899 \
  /tmp/dingdong/usr/bin/dingdong

curl -x http://127.0.0.1:8899 http://example.com/
curl --cacert /tmp/dingdong-accept/com.dingdong.desktop/certs/ca.crt \
     -x http://127.0.0.1:8899 https://example.com/
```

`DINGDONG_AUTOSTART_INTERCEPT=1` 可在启动时自动开启拦截（用于自动化）。

### 7.1 性能基准

需要可用的 X11 显示。无桌面会话时用 Xephyr：

```bash
Xephyr :2 -screen 1600x1200 -ac -noreset &
DISPLAY=:2 metacity &

# 在仓库根目录执行
make build
DISPLAY=:2 make bench-quick        # 合成基准冒烟（5s）
DISPLAY=:2 make bench              # 合成基准正式运行（3 次）
DISPLAY=:2 make bench-shop ARGS="--display :2"        # 电商靶站判定
DISPLAY=:2 make bench-shop-quick ARGS="--display :2"  # 电商靶站冒烟
```

- 合成基准：HTTP/1.1 keep-alive、64 并发、1KB 响应、3s 预热 + 15s 测量，包含抓包、SQLite
  落库和 Tauri 事件；PASS 要求成功 RPS ≥ 500、错误率 ≤ 0.1%、落库率 ≥ 99.9%、响应写入追平。
  结果在 `.tmp/bench/bench-*/summary.json`。
- 电商靶站基准：以 `tools/perf-shop` 为目标，混合真实负载并对比 HTTP/HTTPS（完整 MITM TLS），
  按 `scripts/bench/shop/thresholds.json` 判定回归，报告存档见
  [performance/](performance/)。

两套脚本都使用隔离数据目录与空闲端口，不影响现有数据库。

## 8. 常见问题

- **HTTPS 失败**：确认 CA 已安装且客户端信任；curl 用 `--cacert` 指向应用 CA。
- **访问自签名靶站失败**：为代理上游追加信任 CA，设置
  `DINGDONG_UPSTREAM_CA=/path/to/target-ca.crt`；该变量不影响重放客户端。
- **端口占用**：在监听配置中改用空闲端口；运行中保存失败会保留原监听并提示错误。
  `DINGDONG_PROXY_PORT` 仅用于自动开启时临时单端口监听，不改写 `config/proxy.json`。
- **历史为空**：确认数据目录与启动用户一致；从不同工作目录启动不会改变 app_data_dir。
- **浏览器提示 Web 调试不可用**：使用 `DINGDONG_WEB_DEBUG=1 make dev`，不要只启动
  `make dev-frontend`；确认 1421 未被占用，且通过 `localhost:1420` 打开页面。
- **前端类型错误**：`RequestItem` 只从 `@/services/api` 导入；`frontend/src/types` 是历史遗留。
- **Go 脚本无法编译**：确认本机有 Go 1.20+ 且首次编译未被超时（60s）；脚本只能使用标准库，
  构建与运行禁止联网。
- **界面卡顿**：确认应用连接的是 Tauri 后端（`pnpm tauri dev`），列表只加载元数据，正文按需查询。

更多架构与契约见 [ARCHITECTURE_SUMMARY.md](ARCHITECTURE_SUMMARY.md) 与仓库根 [AGENTS.md](../AGENTS.md)。
