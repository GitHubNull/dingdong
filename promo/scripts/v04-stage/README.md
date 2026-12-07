# v04 拍摄舞台（可复现）

目标：让 `promo/v04-trace` 的所有「领券」画面来自真实靶场，而不是假接口。

## 组成

- `shop.yunshan.test`（hosts → 127.0.0.1）由 Docker 里的 Go 反向代理统一入口：
  - `/preheat/*` → 本地预热页（`market/` 模板生成）
  - `/api/coupon/*` → raceTrackLab `:5000` 的 `/api/scenario/coupon/*`
  - 其余 → perf-shop `:18080`
- raceTrackLab v0.2.4（GitHub Release linux-amd64，单二进制）：
  - 注册/登录：`POST /api/auth/{register,login}`
  - 领取：`POST /api/scenario/coupon/apply?code=RACE2026`（先查后改 + 50ms 窗口）
  - 修复：`POST /api/scenario/coupon/apply-safe?code=RACE2026`（原子 UPDATE）
  - 日志：`GET /api/scenario/coupon/logs`
  - 重置：`POST /api/scenario/coupon/reset?code=RACE2026`
- perf-shop：`--scheme http --mode realistic --addr 0.0.0.0:18080 --dist dist --db shop.db --static true`

## 启动

```bash
# 1) perf-shop（临时目录内）
cd /tmp/perf-shop-run && ./dingdong-perf-shop --scheme http --mode realistic --addr 0.0.0.0:18080 --dist dist --db shop.db --static true &

# 2) raceTrackLab
mkdir -p /tmp/rtt-run && cd /tmp/rtt-run
/tmp/rtt-release/racetracklab-v0.2.4-linux-amd64 -port 5000 -db /tmp/rtt-run/racetracklab.db &

# 3) 舞台代理（容器内 :8080，宿主 :80）
cd promo/scripts/v04-stage/stageproxy && CGO_ENABLED=0 go build -o /tmp/v04-stage/proxy/stageproxy .
docker run -d --name dd-stage-proxy --add-host host.docker.internal:host-gateway \
  -p 80:8080 -v /tmp/v04-stage/proxy:/app -v /tmp/v04-stage/market:/app/market \
  alpine:3.22 /app/stageproxy

# 4) 测试账号 + 预热页
curl -X POST http://127.0.0.1:5000/api/auth/register -H 'Content-Type: application/json' \
  -d '{"username":"market.test","password":"Dd-test-2026"}'
TOKEN=$(curl -s -X POST http://127.0.0.1:5000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"market.test","password":"Dd-test-2026"}' | python3 -c 'import json,sys;print(json.load(sys.stdin)["data"]["token"])')
sh promo/scripts/v04-stage/make-market.sh "$TOKEN" RACE2026

# 5) hosts（沿用 v03 脚本，仅 shop.yunshan.test）
sh scripts/perf-shop-hosts.sh enable
```

## 真实并发拍摄

```bash
# 漏洞版：12 路并发（经叮咚 8888 代理，历史可截）
python3 promo/scripts/v04-stage/burst.py "$TOKEN" 12 apply http://shop.yunshan.test http://127.0.0.1:8888
# 修复版：reset 后 12 路
python3 promo/scripts/v04-stage/burst.py "$TOKEN" 12 apply-safe http://shop.yunshan.test http://127.0.0.1:8888
# 输出：/tmp/v04-stage/burst/{apply,apply-safe}.json（真实状态与日志）
```

- 实测：漏洞版 12/12 200；修复版 1×200 + 11×400。
- 叮咚界面另用真实 UI 跑一遍并发模板（优惠券并发使用检测，12 VUs）截取结果表；截图中的 token 在片内已打码。
- 预热页 token 只写入 `/tmp`（`make-market.sh` 生成的 app.js），不入库；截图与源码重绘中均截断。

## 拍摄注意

- 每轮先 reset；不要把 `burst` 的 JSON 手改成别的数字。
- 预热页是虚构客户活动页；接口/日志/并发结果均真实。
- 片内右下与落版保留「剧情演绎 · 本地靶场（云杉商城）· 非真实网站」。
