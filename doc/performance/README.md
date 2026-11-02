# 性能测试报告存档

本目录归档叮咚代理的历次性能测试报告，为版本升级与性能改进提供对照基线。
基准口径与运行方式见 [`../开发/性能基准.md`](../开发/性能基准.md)，靶站说明见
[`../开发/perf-shop.md`](../开发/perf-shop.md)。
根目录文档目录已由 `docs/` 更名为 `doc/`；更名前的报告正文、`summary.json` 与 CHANGELOG
旧条目中保留的 `docs/performance/...` 是历史路径，作为存档不回改。

## 报告列表

| 报告 | 日期 | 被测版本 | 口径 | 结论 |
|---|---|---|---|---|
| [2026-10-26-v1](reports/2026-10-26-v1/README.md) | 2026-10-26 | 叮咚 v1.0.0（f57eadb） | bench-shop 混合电商负载，HTTP/HTTPS 双 profile | PASS，建立首版基线 |

## 测试口径说明

存在两套互补的基准，均由 `make` 入口驱动：

- `make bench` / `make bench-quick`：合成源站口径。内嵌 1KB 固定响应源站，单端点
  GET，测量纯代理转发吞吐的回归；该基准当前未单独存档报告。
- `make bench-shop` / `make bench-shop-quick`：电商靶站口径。目标为 git 子模块
  `tools/perf-shop`（realistic 模式），按权重混合真实流量（商品列表/详情/搜索、SPA
  首页、静态图片/资产、少量下单），同一轮依次跑 HTTP 与 HTTPS 两个 profile，
  HTTPS 走完整 MITM TLS 链路并输出 TLS 开销对比。

### bench-shop 判定阈值

阈值保存在 [scripts/bench/shop/thresholds.json](../../scripts/bench/shop/thresholds.json)，
`--mode record` 在全部检查通过时以当轮中位数的指定比例落盘（RPS ×0.8、p99 ×1.2、
错误率 ≤0.005、落库率 ≥0.995、TLS 开销比 ≤1.5），此后 `--mode check`（默认）
按阈值判定 PASS/FAIL。版本升级后如确认性能变化为预期改进，可用 record 模式滚动基线，
并在对应报告中说明滚动原因。

## 复跑方法

```bash
# 前置：靶站已构建（tools/perf-shop 内 make install && make build，
#       且 HTTPS 已生成 runtime/certs/shop-ca.crt）
make bench-shop ARGS="--display :2"                      # 3-run 正式判定
make bench-shop-quick ARGS="--display :2"                # 冒烟
make bench-shop ARGS="--display :2 --mode record \
  --emit-report doc/performance/reports/<日期>-v<N>"   # 新基线 + 产出报告数据
```

需要 X11 显示（可用 Xephyr：`Xephyr :2 -screen 1600x1200 -ac -noreset &`
与 `DISPLAY=:2 metacity &`）。原始数据在 `.tmp/bench/bench-shop-*/` 下
（`--emit-report` 会把 summary.json 与 metrics.md 复制进报告目录）。

## 新增报告流程

1. 版本变更后跑 `make bench-shop --mode record --emit-report doc/performance/reports/<日期>-v<N>`。
2. 在报告目录写 `README.md`：环境、口径、结果表、与上版基线的差异分析、结论。
3. 更新本页报告列表表格。
