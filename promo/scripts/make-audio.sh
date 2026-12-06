#!/bin/sh
# 音乐 + 音效 + 旁白混音 → audio/final.wav（片长取版本 timeline.js 的 DUR，含 ducking 与 −14 LUFS 母带），并跑 narration check。
# 用法: sh promo/scripts/make-audio.sh <version-dir>
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
V=${1:?usage: make-audio.sh <version-dir>}
SKILL=${SKILL:-/home/wgh/.qoder/skills/motion-showreel}
DUR=$(node --input-type=module -e 'import { pathToFileURL } from "node:url"; const m = await import(pathToFileURL(process.argv[1]).href); console.log(m.DUR);' "$V/timeline.js")
cd "$V"
node "$SKILL/scripts/audio.mjs" build score.mjs --out audio/music.wav
node "$SKILL/scripts/audio.mjs" build score-sfx.mjs --out audio/sfx.wav
node "$SKILL/scripts/narration.mjs" mix . --bgm audio/music.wav --bgm-source ai --sfx audio/sfx.wav --sfx-source ai \
  --duration "$DUR" --bgm-gain 0.46 --sfx-gain 0.62 --duck-db -12 --out audio/final.mix.wav
# 交付母带：给 AAC 编码留足真峰值余量（AAC 256k 约 +2.6 dB 过冲），目标 TP -4.5
ffmpeg -v error -y -i audio/final.mix.wav -af "loudnorm=I=-14:TP=-4.5:LRA=11" -ac 2 -ar 48000 -c:a pcm_s16le audio/final.wav
node --input-type=module -e '
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const mix = JSON.parse(readFileSync("audio/mix.json", "utf8"));
mix.file = "audio/final.wav";
mix.audioSha256 = createHash("sha256").update(readFileSync("audio/final.wav")).digest("hex");
writeFileSync("audio/mix.json", JSON.stringify(mix, null, 2) + "\n");
'
node "$SKILL/scripts/narration.mjs" check . --duration "$DUR" --audio audio/final.wav
