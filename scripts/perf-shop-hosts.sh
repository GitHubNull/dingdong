#!/bin/sh
# 本地靶场域名映射（推广片拍摄/截图用；随时可还原）
#
# 用法：
#   sh scripts/perf-shop-hosts.sh enable    # 写入映射（需要 sudo，先自动备份 /etc/hosts）
#   sh scripts/perf-shop-hosts.sh disable   # 只删除本脚本管理的块，保留其它条目
#   sh scripts/perf-shop-hosts.sh status    # 查看映射与解析结果
#   sh scripts/perf-shop-hosts.sh cap /path/to/dingdong-perf-shop
#                                           # 可选：给靶场二进制 CAP_NET_BIND_SERVICE，便于跑 80 端口
#
# 默认域名：shop.yunshan.test（RFC 2606 保留 TLD，天然标注为测试域）。
# 覆盖域名：DD_SHOP_DOMAIN=xxx.test sh scripts/perf-shop-hosts.sh enable
set -eu

DOMAIN=${DD_SHOP_DOMAIN:-shop.yunshan.test}
BEGIN="# BEGIN dingdong-perf-shop (managed)"
END="# END dingdong-perf-shop"
HOSTS=${HOSTS_FILE:-/etc/hosts}

say() { printf '%s\n' "$*"; }
as_root() { if [ "$(id -u)" -eq 0 ]; then "$@"; else sudo "$@"; fi; }
have_block() { grep -qF "$BEGIN" "$HOSTS" 2>/dev/null; }

case "${1:-}" in
  enable)
    if have_block; then
      say "✓ 映射已存在：$DOMAIN → 127.0.0.1"
    else
      backup="/etc/hosts.dingdong-perf-shop.$(date +%Y%m%d-%H%M%S).bak"
      as_root cp -p "$HOSTS" "$backup"
      say "→ 已备份 $HOSTS 到 $backup"
      printf '\n%s\n127.0.0.1 %s\n%s\n' "$BEGIN" "$DOMAIN" "$END" | as_root tee -a "$HOSTS" >/dev/null
      say "✓ 已写入映射：$DOMAIN → 127.0.0.1"
    fi
    if getent hosts "$DOMAIN" | grep -q '^127\.0\.0\.1'; then
      say "✓ 解析验证：$(getent hosts "$DOMAIN" | head -1)"
    else
      say "! 解析未生效，请检查 $HOSTS 或系统 DNS 优先级（如 systemd-resolved）。"
    fi
    say "  靶场运行示例：SHOP_ADDR=127.0.0.1:18080 SHOP_SCHEME=http ./dingdong-perf-shop"
    say "  拍摄/截图完成後：sh scripts/perf-shop-hosts.sh disable"
    ;;
  disable)
    if ! have_block; then
      say "• 没有找到本脚本写入的映射块（可能已还原）。"
      exit 0
    fi
    tmp=$(mktemp)
    awk -v b="$BEGIN" -v e="$END" '$0==b{skip=1} !skip{print} $0==e{skip=0}' "$HOSTS" > "$tmp"
    as_root cp "$tmp" "$HOSTS"
    rm -f "$tmp"
    say "✓ 已删除映射块（其它 hosts 条目不受影响）。"
    if getent hosts "$DOMAIN" | grep -q '^127\.0\.0\.1'; then
      say "! 仍能解析到 127.0.0.1：可能来自 DNS 缓存或其它配置，请复查。"
    fi
    ;;
  status)
    if have_block; then
      say "• 映射块存在："
      awk -v b="$BEGIN" -v e="$END" '$0==b{show=1} show{print} $0==e{show=0}' "$HOSTS" | sed 's/^/    /'
    else
      say "• 当前没有本脚本写入的映射块。"
    fi
    if getent hosts "$DOMAIN" >/dev/null 2>&1; then
      say "• 解析：$(getent hosts "$DOMAIN" | head -1)"
    else
      say "• 解析：未命中（正常，enable 后生效）"
    fi
    ;;
  cap)
    bin=${2:-}
    if [ -z "$bin" ] || [ ! -x "$bin" ]; then
      say "用法：sh scripts/perf-shop-hosts.sh cap <dingdong-perf-shop 可执行文件>"; exit 2
    fi
    as_root setcap cap_net_bind_service=+ep "$bin"
    say "✓ 已授予 CAP_NET_BIND_SERVICE：$bin"
    say "  现在可以跑 80 端口（URL 不带端口号）："
    say "  SHOP_ADDR=127.0.0.1:80 SHOP_SCHEME=http SHOP_DIST=<dist> SHOP_DB=<db> SHOP_RUNTIME=<dir> $bin"
    say "  还原：sudo setcap -r $bin"
    ;;
  *)
    sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//'
    exit 2
    ;;
esac
