#!/usr/bin/env python3
"""真实并发领券（拍摄用）：reset → N 路并发 → /logs 对账。
用法: python3 burst.py <token> <n> [apply|apply-safe] [base] [proxy]
默认 base=http://shop.yunshan.test, proxy 空=直连舞台；传 http://127.0.0.1:8888 时经叮咚代理抓包。
"""
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

token = sys.argv[1]
n = int(sys.argv[2]) if len(sys.argv) > 2 else 20
endpoint = sys.argv[3] if len(sys.argv) > 3 else "apply"
base = sys.argv[4] if len(sys.argv) > 4 else "http://shop.yunshan.test"
proxy = sys.argv[5] if len(sys.argv) > 5 else ""
code = "RACE2026"
opener = urllib.request.build_opener(
    urllib.request.ProxyHandler({"http": proxy, "https": proxy}) if proxy else urllib.request.ProxyHandler({})
)
auth = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def call(path, method="GET"):
    req = urllib.request.Request(base + path, method=method, headers=auth)
    try:
        with opener.open(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")


def fire(_):
    return call(f"/api/coupon/{endpoint}?code={code}", "POST")


status, _ = call(f"/api/coupon/reset?code={code}", "POST")
print("reset:", status)
started = time.time()
with ThreadPoolExecutor(max_workers=n) as pool:
    results = list(pool.map(fire, range(n)))
elapsed = time.time() - started
statuses = {}
for st, body in results:
    key = f"{st}:{body.get('message', '')[:40]}"
    statuses[key] = statuses.get(key, 0) + 1
logs_status, logs_body = call("/api/coupon/logs")
logs = logs_body.get("data") or []
summary = {
    "endpoint": endpoint,
    "n": n,
    "elapsed": round(elapsed, 3),
    "statuses": statuses,
    "logs": logs,
    "logsStatus": logs_status,
    "responses": [{"status": st, "body": body} for st, body in results],
}
out = f"/tmp/v04-stage/burst/{endpoint}.json"
import os
os.makedirs("/tmp/v04-stage/burst", exist_ok=True)
with open(out, "w", encoding="utf-8") as f:
    json.dump(summary, f, ensure_ascii=False, indent=2)
print(json.dumps(statuses, ensure_ascii=False))
print("logs:", len(logs), "→", out)
