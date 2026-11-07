#!/usr/bin/env bash
# 从 git log 生成 Release Notes，按 Conventional Commits 前缀中文分组。
# 用法: gen-release-notes.sh <current_tag>
set -euo pipefail

CURRENT_TAG="${1:-}"
if [[ -z "$CURRENT_TAG" ]]; then
  echo "用法: gen-release-notes.sh <current_tag>" >&2
  exit 1
fi
git rev-parse -q --verify "refs/tags/${CURRENT_TAG}" >/dev/null \
  || { echo "tag ${CURRENT_TAG} 不存在" >&2; exit 1; }

# 上一个 v 版本 tag（沿当前 tag 祖先链回溯）；无则退化为全量历史
PREV_TAG="$(git describe --tags --abbrev=0 --match 'v[0-9]*' "${CURRENT_TAG}^" 2>/dev/null || true)"
if [[ -n "$PREV_TAG" ]]; then
  RANGE="${PREV_TAG}..${CURRENT_TAG}"
  COMPARE_URL_LINE=""
  if [[ -n "${GITHUB_REPOSITORY:-}" ]]; then
    COMPARE_URL_LINE="**Full Changelog**: https://github.com/${GITHUB_REPOSITORY}/compare/${PREV_TAG}...${CURRENT_TAG}"
  fi
else
  RANGE="${CURRENT_TAG}"
  COMPARE_URL_LINE=""
fi

declare -A GROUP_TITLES=(
  [feat]="### ✨ 新功能"
  [fix]="### 🐛 Bug 修复"
  [perf]="### ⚡ 性能优化"
  [refactor]="### ♻️ 重构"
  [docs]="### 📝 文档"
  [test]="### ✅ 测试"
  [build]="### 🔧 构建"
  [ci]="### 👷 CI"
  [chore]="### 🧹 杂项"
  [style]="### 💄 样式"
  [revert]="### ⏪ 回滚"
)
ORDER=(feat fix perf refactor docs test build ci chore style revert)

mapfile -t LINES < <(git log --no-merges --pretty=format:'%h|%s' "$RANGE")

declare -A BUCKETS
OTHERS=()

for line in "${LINES[@]}"; do
  sha="${line%%|*}"
  msg="${line#*|}"
  CC_RE='^([a-zA-Z]+)(\([^)]+\))?!?: (.+)$'
  if [[ "$msg" =~ $CC_RE ]]; then
    type="${BASH_REMATCH[1],,}"
    scope="${BASH_REMATCH[2]}"
    desc="${BASH_REMATCH[3]}"
    breaking=""
    [[ "$msg" == *"!:"* ]] && breaking="⚠️ [breaking] "
    item="- ${breaking}${scope:+**${scope//[()]/}**: }${desc} (${sha})"
    if [[ -n "${GROUP_TITLES[$type]:-}" ]]; then
      BUCKETS[$type]+="${item}"$'\n'
    else
      OTHERS+=("- ${msg} (${sha})")
    fi
  else
    OTHERS+=("- ${msg} (${sha})")
  fi
done

{
  echo "## ${CURRENT_TAG}"
  echo
  has_body="false"
  for t in "${ORDER[@]}"; do
    if [[ -n "${BUCKETS[$t]:-}" ]]; then
      echo "${GROUP_TITLES[$t]}"
      echo
      echo -n "${BUCKETS[$t]}"
      echo
      has_body="true"
    fi
  done
  if (( ${#OTHERS[@]} > 0 )); then
    echo "### 📦 其他"
    echo
    printf '%s\n' "${OTHERS[@]}"
    echo
    has_body="true"
  fi
  if [[ "$has_body" == "false" ]]; then
    echo "_此版本区间内没有常规提交。_"
    echo
  fi
  if [[ -n "$COMPARE_URL_LINE" ]]; then
    echo "$COMPARE_URL_LINE"
  fi
}
