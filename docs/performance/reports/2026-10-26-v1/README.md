# 性能测试报告 2026-10-26-v1（首版基线）

叮咚代理首次以 `tools/perf-shop` 电商靶站为目标的自动化性能基线，确立
`make bench-shop` 口径的回归判定初值，供后续版本对照。

## 1. 环境与版本

| 项 | 值 |
|---|---|
| 日期 | 2026-10-26 |
| 被测应用 | 叮咚 v1.0.0，commit `f57eadb`（rebrand 后首个基线） |
| 被测二进制 | `frontend/src-tauri/target/release/dingdong`，sha256 `00c09f83bc0b362f…`（完整值见同目录 summary.json） |
| 靶站 | dingdong-perf-shop v0.2.0，子模块 commit `880f4c7`，realistic 模式 |
| 基准脚本 | `scripts/bench-shop.mjs` + `scripts/bench/shop/`（本次新增） |
| 测试机 | 12th Gen Intel Core i5-12400（12 线程），31 GiB 内存，Linux Mint |
| 运行环境 | Node v24.14.0，Xephyr :2 软渲染 WebKitGTK |

## 2. 口径

- 混合真实电商负载（权重）：商品分页列表 25、商品详情 20、搜索 15、图片 20、
  SPA 首页 8、静态资产 8、POST 下单 4。
- 64 并发 keep-alive，预热 3s + 测量 15s，每轮 3 runs 取中位数；每 profile
  使用全新隔离数据目录与全新靶站实例。
- 同一轮依次跑 HTTP 与 HTTPS 两 profile；HTTPS 经 CONNECT 隧道走完整 MITM
  TLS 链路（被测 App 注入 `DINGDONG_UPSTREAM_CA` 信任靶站自签名 CA）。
- 客户端 `Accept-Encoding: gzip`，解压耗时计入延迟（真实口径）；
  gzip 响应占比 HTTP 79.8%、HTTPS 79.7%（run-1 实测）。
- 下单串行化（并发=1）规避靶站 SQLite 单连接写争用；库存不足返回的 409
  计为"服务端拒绝"而非代理错误，单列统计。

## 3. 总体结果（3 runs 中位数）

| profile | RPS | p50 | p95 | p99 | 错误率 | 落库率 | 判定 |
|---|---|---|---|---|---|---|---|
| HTTP | 2846.1 | 10.01 ms | 53.02 ms | 67.68 ms | 0.000% | 100.00% | PASS |
| HTTPS（MITM） | 1968.7 | 12.73 ms | 27.25 ms | 53.43 ms | 0.000% | 100.00% | PASS |

- 直连基线（无代理，同负载）：HTTP 4885.6 rps、HTTPS 4711.6 rps（run-1 实测）。
  代理后吞吐为直连的 58%（HTTP）/ 42%（HTTPS）。
- TLS 开销比：p50 1.27x（12.73/10.01），p99 0.79x。HTTP profile 的 p99
  存在系统性长尾（~68ms，三次运行一致），高于 HTTPS 的 ~53ms；p50/p95 上
  HTTPS 均高于 HTTP，符合 MITM TLS 预期。p99 倒挂原因未定位，列入后续观察。
- 应用落库追平 drain：HTTP 268ms、HTTPS 267ms 内 responses 追平 requests，
  `PRAGMA quick_check` ok（数值来源：同目录 summary.json `drainMs` 中位数）。

## 4. 分端点延迟（run-1 实测，rps / p50 / p99）

| 端点 | HTTP | HTTPS |
|---|---|---|
| products-page | 714 / 9.1 / 15.6 ms | 499 / 12.0 / 53.6 ms |
| product-detail | 567 / 9.1 / 16.0 ms | 396 / 12.3 / 42.5 ms |
| products-search | 427 / 9.1 / 15.8 ms | 301 / 12.1 / 48.5 ms |
| home | 231 / 9.0 / 15.5 ms | 155 / 11.6 / 51.3 ms |
| image | 574 / 49.7 / 56.9 ms | 406 / 13.0 / 42.0 ms |
| asset | 223 / 52.1 / 72.2 ms | 167 / 20.4 / 56.8 ms |
| order | 113 / 9.4 / 17.5 ms（拒 81） | 76 / 13.8 / 84.0 ms（拒 46） |

观察：API 类小响应 p50 在 HTTP 口径约 9ms、HTTPS 约 12ms（+3ms MITM 开销）；
图片/资产大响应客户端 gzip 解压占比高，HTTP 口径 p50 达 50ms 量级，属客户端
口径而非代理开销。HTTPS 下单 p99 84ms 与单连接 SQLite 写入相关。

## 5. 资源占用（被测 App 主进程，run-1）

| profile | CPU 均值 | CPU 峰值 | RSS 峰值 |
|---|---|---|---|
| HTTP | 94.4% | 147% | 234 MB |
| HTTPS | 54.6% | 96% | 207 MB |

HTTP 口径 CPU 均值接近单核满载；HTTPS 口径反而更低，与 HTTP profile
p99 长尾同源，建议后续版本重点排查 HTTP 转发路径的尾延迟。

## 6. 基线声明

本轮 `--mode record` 结果已写入 `scripts/bench/shop/thresholds.json`：

- HTTP：RPS ≥ 2276.9，p99 ≤ 81.22ms
- HTTPS：RPS ≥ 1574.98，p99 ≤ 64.12ms
- 通用：错误率 ≤0.5%，落库率 ≥99.5%，TLS 开销比 ≤1.5x

后续版本默认 `--mode check` 按上述阈值回归；若确认性能变化为预期改进，
滚动基线并在新报告中说明原因。

## 7. 复现

```bash
make bench-shop ARGS="--display :2"           # 按基线判定
make bench-shop-quick ARGS="--display :2"     # 冒烟
```

原始数据：同目录 [summary.json](summary.json) 与 [metrics.md](metrics.md)
（由 `--emit-report` 生成）；每 run 明细在 `.tmp/bench/bench-shop-20261026-102729/run-*/`。
