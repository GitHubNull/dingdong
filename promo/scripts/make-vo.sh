#!/bin/sh
# 旁白流水线：VO 表 → edge-tts 逐句合成（缓存） → 拼 120s → narration.mjs import。
# 用法: sh promo/scripts/make-vo.sh <version-dir> <voice> <rate> <tag>
#   A/B 试听:  sh promo/scripts/make-vo.sh promo/v02-lab zh-CN-YunxiNeural +10% ab-yunxi
#             node promo/scripts/vo-ab.mjs promo/v02-lab ab-yunxi
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
PROMO=$(cd "$HERE/.." && pwd)
V=${1:?usage: make-vo.sh <version-dir> <voice> <rate> <tag>}
VOICE=${2:?voice, e.g. zh-CN-YunxiNeural}
RATE=${3:-+10%}
TAG=${4:-main}
SKILL=${SKILL:-/home/wgh/.qoder/skills/motion-showreel}
PY=${PY:-$PROMO/.venv/bin/python}
[ -x "$PY" ] || { echo "✗ 缺少 $PY：先在仓库根执行 uv venv promo/.venv && uv pip install edge-tts"; exit 1; }

node "$HERE/vo-plan.mjs" "$V"
http_proxy=${http_proxy:-http://127.0.0.1:7890} https_proxy=${https_proxy:-http://127.0.0.1:7890} \
  "$PY" "$HERE/vo_gen.py" --project "$V" --plan "$V/audio/vo-plan.json" --voice "$VOICE" --rate "$RATE" --tag "$TAG"
node "$HERE/vo-assemble.mjs" "$V" "$TAG"
node "$SKILL/scripts/narration.mjs" import "$V" --audio "$V/audio/narration.wav" --timestamps "$V/audio/segments.json"
