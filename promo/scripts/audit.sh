#!/bin/sh
# 一键安全/契约审计：审计静帧渲染 → 源码色值 → 设计层禁色 → 运动契约 →（有片时）成片抽查。
# 用法: sh audit.sh <version-dir>
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
V=${1:?usage: audit.sh <version-dir>}
SKILL=${SKILL:-/home/wgh/.qoder/skills/motion-showreel}

echo '── 1/5 渲染审计静帧（?audit=1：截图/logo/手机屏区域遮黑，只审计设计层）──'
DUR=$(node --input-type=module -e 'import { pathToFileURL } from "node:url"; const m = await import(pathToFileURL(process.argv[1]).href); console.log(m.DUR);' "$V/timeline.js")
STEP=$(node -e 'console.log(process.argv[1] > 200 ? 1.0 : 0.5)' "$DUR")
node "$SKILL/scripts/render.mjs" "$V" --size 960x540 --range "0:${DUR}:${STEP}" --q "audit=1" --out "$V/qa/audit" >/dev/null

echo '── 2/5 源码色值审计 ──'
node "$HERE/check-palette.mjs" --source "$V"

echo '── 3/5 审计静帧禁色扫描 ──'
node "$HERE/check-palette.mjs" --dir "$V/qa/audit"

echo '── 4/5 运动契约（无静止切 / 防糊 / 落版持续运动）──'
node "$HERE/check-motion.mjs" "$V"

if [ -f "$V/out/final.mp4" ]; then
  echo '── 5/5 成片禁色抽查 ──'
  node "$HERE/check-palette.mjs" --mp4 "$V/out/final.mp4"
else
  echo '── 5/5 成片不存在，跳过 MP4 抽查（build 后重跑）──'
fi
echo '✓ audit 完成'
