#!/bin/sh
# 按版本 copy.js 的用字重新生成 Noto Sans SC 子集字体（Google Fonts text= 接口）。
# 用法: sh make-cjk-subset.sh <version-dir>
# 网络需要代理时: http_proxy=http://127.0.0.1:7890 https_proxy=... sh make-cjk-subset.sh ...
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
V=${1:?usage: make-cjk-subset.sh <version-dir>}
V=$(cd "$V" && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

CHARS=$(node --input-type=module -e '
import { pathToFileURL } from "node:url";
const m = await import(pathToFileURL(process.argv[1]).href);
process.stdout.write(m.cjkChars());' "$V/copy.js")
[ -n "$CHARS" ] || { echo "✗ copy.js 未提取到中文字符"; exit 1; }

ENC=$(node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$CHARS")
ENC_LEN=$(printf '%s' "$ENC" | wc -c)
if [ "$ENC_LEN" -gt 7200 ]; then
  echo "✗ 字符集编码后 URL 过长（$ENC_LEN 字节），Google Fonts text= 单请求不可靠。"
  echo "  需精简文案，或新增分块方案（二段子集 + unicode-range）。"
  exit 1
fi
UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
URL="https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;600&display=swap&text=$ENC"

curl -fsSL -A "$UA" --max-time 90 "$URL" -o "$TMP/noto.css" || {
  echo "✗ 无法访问 Google Fonts（设置 http_proxy/https_proxy 后重试）"; exit 1; }
grep -q 'fonts.gstatic.com' "$TMP/noto.css" || { echo "✗ Google Fonts 未返回字体 URL"; exit 1; }

# 解析 @font-face 的 weight 与 woff2 URL
mkdir -p "$V/fonts"
node -e '
const fs = require("fs");
const { execFileSync } = require("node:child_process");
const css = fs.readFileSync(process.argv[1], "utf8");
const re = /font-weight:\s*(\d+);[\s\S]*?src:\s*url\((https:[^)]+)\)/g;
let m, rows = [];
while ((m = re.exec(css))) rows.push([m[1], m[2]]);
if (!rows.length) { console.error("✗ CSS 中未解析到 @font-face"); process.exit(1); }
const dir = process.argv[2];
for (const [w, url] of rows) {
  const out = `${dir}/NotoSansSC-w${w}.woff2`;
  execFileSync("curl", ["-fsSL", "--max-time", "90", url, "-o", out], { stdio: "inherit" });
  console.log(`  → fonts/NotoSansSC-w${w}.woff2 (${fs.statSync(out).size} bytes)`);
}
console.log("weights:", rows.map(r => r[0]).join(","));' "$TMP/noto.css" "$V/fonts"

printf '%s\n' "$CHARS" > "$V/fonts/subset-chars.txt"
echo "✓ 中文字体子集已生成（$(printf '%s' "$CHARS" | wc -m) 字符）"
