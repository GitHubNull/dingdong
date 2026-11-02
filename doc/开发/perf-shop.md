# 性能测试电商靶站（tools/perf-shop）

`tools/perf-shop` 是独立子模块，提供模拟电商平台，用于叮咚代理抓包/性能测试。
独立私有仓库：`GitHubNull/dingdong-perf-shop`。它不参与主 Tauri 构建，也不改变
`make bench` 的 500 rps 合成口径。

## 1. 初始化

```bash
git submodule update --init --recursive
```

首次克隆主仓库时带 `--recurse-submodules`，或在上面的命令后手动初始化。

## 2. 快速启动

```bash
cd tools/perf-shop
make install
make build
make run
```

默认地址：`https://127.0.0.1:18080`（首次启动自动生成 `runtime/certs/` 自签名 CA/证书）。

```bash
curl --cacert runtime/certs/shop-ca.crt https://127.0.0.1:18080/api/health
```

### 模式 / 协议

```bash
make run           # HTTPS + realistic（默认）
make run-http      # HTTP + realistic
make run-perf      # HTTPS + perf
make run-perf-http # HTTP + perf
```

环境变量：`SHOP_SCHEME=http|https`、`SHOP_MODE=realistic|perf`、`SHOP_ADDR`、`SHOP_DIST`、
`SHOP_DB`。

- `realistic`：完整 64 商品、图片/横幅、完整 SPA、SQLite 订单、gzip/缓存。
- `perf`：`/` 为轻量性能落地页；提供固定 `/api/bench?bytes=1024` 与 `/api/bench/echo`；
  订单接口禁用，适合快速吞吐测试。

## 3. 通过叮咚抓 HTTPS 自签名靶站

叮咚上游 rustls 默认只信任 webpki 根证书。对测试靶站显式增加上游 CA：

```bash
DINGDONG_UPSTREAM_CA=/absolute/path/tools/perf-shop/runtime/certs/shop-ca.crt \
DINGDONG_AUTOSTART_PROXY=1 DINGDONG_PROXY_PORT=8899 \
  ./frontend/src-tauri/target/release/dingdong
```

客户端仍需信任叮咚自己的 MITM CA（原有流程）。HTTP 模式不需要任何 CA。

浏览器通过代理加载：

```bash
google-chrome --proxy-server=http://127.0.0.1:8899 \
  --proxy-bypass-list='<-loopback>' \
  https://127.0.0.1:18080/
```

检查叮咚历史：首页 HTML、hashed JS/CSS、商品图/横幅、`/api/products` 等请求应全部出现；
`/api/nope` 应显示 JSON 404。

## 4. 开发（前后端分离）

```bash
cd tools/perf-shop
make dev-server   # 后端 API，默认 HTTPS、静态关闭
make dev-web      # Vite 5174，/api 代理到 18080
# 或 make dev 同时启动
```

生产必须使用 `make build` 后的 `frontend/dist`，由 Axum 托管。

## 5. 验证

```bash
cd tools/perf-shop
make verify        # lint + test + build + check-size + check-assets
make certs         # 仅重新生成本地 CA/证书
```

子模块自带行数门禁（Rust ≤400、Vue ≤400、TS ≤350、CSS ≤400、JSON ≤500）与图片预算门禁
（总量 ≤10MB、单文件 ≤2MB）。子模块不在主仓 `make check-size` 扫描范围内，需在子目录
单独执行。

## 6. 已知限制

- 无登录、真实支付、库存扣减、后台管理、SSR。
- 订单使用单连接 SQLite，适合演示/抓包，不针对高并发下单优化。
- 本地 TLS 证书是测试用途；生产部署与 HTTPS 域名不在范围。
- 已接入主仓基准：`make bench-shop`（混合电商负载，HTTP/HTTPS 双 profile），阈值在
  [`scripts/bench/shop/thresholds.json`](../../scripts/bench/shop/thresholds.json)，
  详见[性能基准](性能基准.md)与[报告存档](../performance/README.md)。

详细说明见子模块 [`tools/perf-shop/README.md`](../../tools/perf-shop/README.md) 与子模块
自有的 [`docs/API.md`](../../tools/perf-shop/docs/API.md)、
[`docs/TLS.md`](../../tools/perf-shop/docs/TLS.md)、
[`docs/ASSETS.md`](../../tools/perf-shop/docs/ASSETS.md)（注意与主仓 `doc/` 区分）。
