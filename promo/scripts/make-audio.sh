#!/bin/sh
# 音乐 + 音效 + 旁白混音 → audio/final.wav（精确 120s，含 ducking 与 −14 LUFS 母带），并跑 narration check。
# 用法: sh promo/scripts/make-audio.sh <version-dir>
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
V=${1:?usage: make-audio.sh <version-dir>}
SKILL=${SKILL:-/home/wgh/.qoder/skills/motion-showreel}
cd "$V"
node "$SKILL/scripts/audio.mjs" build score.mjs --out audio/music.wav
node "$SKILL/scripts/audio.mjs" build score-sfx.mjs --out audio/sfx.wav
node "$SKILL/scripts/narration.mjs" mix . --bgm audio/music.wav --bgm-source ai --sfx audio/sfx.wav --sfx-source ai \
  --duration 120 --bgm-gain 0.46 --sfx-gain 0.62 --duck-db -12 --out audio/final.wav
node "$SKILL/scripts/narration.mjs" check . --duration 120 --audio audio/final.wav
