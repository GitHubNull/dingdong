#!/bin/sh
# 把 shared 母版复制进版本目录。渲染器静态服务根=项目目录，禁止 ../ 与外部软链，
# 因此每个版本必须自包含。用法: sh sync-shared.sh <version-dir>
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
PROMO=$(cd "$HERE/.." && pwd)
V=${1:?usage: sync-shared.sh <version-dir>}
V=$(cd "$V" && pwd)
mkdir -p "$V/fonts" "$V/assets"
cp -p "$PROMO/shared/fonts/InterVariable.woff2" "$V/fonts/"
cp -p "$PROMO/shared/fonts/JetBrainsMono-subset.woff2" "$V/fonts/"
cp -p "$PROMO"/shared/ui-shots/*.png "$V/assets/"
echo "✓ shared → $V"
echo "  fonts:  $(ls "$V/fonts" | tr '\n' ' ')"
echo "  assets: $(ls "$V/assets" | tr '\n' ' ')"
