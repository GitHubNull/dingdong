#!/bin/sh
# 渲染视频封面：1920×1080 / 1280×720 / 1146×717（B站）。输出到 <version>/out/。
# 用法: sh cover.sh [version-dir]
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
V=${1:-"$HERE/../v01-keynote"}
SKILL=${SKILL:-/home/wgh/.qoder/skills/motion-showreel}
V=$(cd "$V" && pwd)
mkdir -p "$V/out"
render() {
  node "$SKILL/scripts/render.mjs" "$V" --size "$1" --still 1.6 --q "cover=1" --out "$V/qa/cover-$2" >/dev/null
  cp "$V/qa/cover-$2/t_001.60.png" "$V/out/$2.png"
  echo "  → out/$2.png ($1)"
}
echo '── 渲染封面（?cover=1，t=1.6s 动画落定）──'
render 1920x1080 cover-1920x1080
render 1280x720  cover-1280x720
render 1200x750  cover-bilibili-1200x750
echo '✓ 封面完成'
