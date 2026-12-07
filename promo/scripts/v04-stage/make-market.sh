#!/bin/sh
# 生成拍摄用的云杉商城预热页（含真实测试 token，只写 /tmp，不入库）。
# 用法: sh make-market.sh <token> [code]
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
TOKEN=${1:?usage: make-market.sh <token> [code]}
CODE=${2:-RACE2026}
OUT=${OUT:-/tmp/v04-stage/market}
mkdir -p "$OUT"
cp "$HERE/market/index.html" "$OUT/index.html"
cp "$HERE/market/style.css" "$OUT/style.css"
node -e '
const fs = require("fs");
const [src, out, token, code] = process.argv.slice(1);
const text = fs.readFileSync(src, "utf8")
  .replaceAll("__TOKEN__", token)
  .replaceAll("__CODE__", code);
fs.writeFileSync(out, text);
' "$HERE/market/app.js.in" "$OUT/app.js" "$TOKEN" "$CODE"
echo "✓ market page → $OUT (code=$CODE, token=${TOKEN%?????????}…)"
