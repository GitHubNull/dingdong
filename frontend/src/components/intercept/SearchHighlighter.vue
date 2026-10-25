<template>
  <div 
    ref="contentContainer"
    class="search-highlighter"
    v-html="highlightedContent"
  ></div>
</template>

<script setup lang="ts">
import { ref, computed, watch, watchEffect, nextTick } from 'vue'
import type { SearchOptions } from './MessageSearchBox.vue'

// Props
const props = defineProps<{
  content: string
  searchQuery: string
  searchOptions: SearchOptions
  currentMatchIndex?: number
}>()

// Emits
const emit = defineEmits<{
  matchesFound: [matches: number]
  matchIndexChanged: [index: number]
}>()

// 响应式数据
const contentContainer = ref<HTMLElement>()
const matches = ref<RegExpMatchArray[]>([])
const currentIndex = ref(0)

// 监听搜索变化并更新匹配
watchEffect(() => {
  if (!props.searchQuery || !props.content) {
    matches.value = []
    emit('matchesFound', 0)
    return
  }

  try {
    const regex = createSearchRegex(props.searchQuery, props.searchOptions)
    const matchArray = Array.from(props.content.matchAll(regex))
    matches.value = matchArray
    emit('matchesFound', matchArray.length)
  } catch (error) {
    console.warn('搜索正则表达式错误:', error)
    matches.value = []
    emit('matchesFound', 0)
  }
})

// 计算高亮内容
const highlightedContent = computed(() => {
  if (!props.searchQuery || !props.content || matches.value.length === 0) {
    return escapeHtml(props.content)
  }

  // 处理高亮
  let result = ''
  let lastIndex = 0

  matches.value.forEach((match, index) => {
    const matchStart = match.index!
    const matchEnd = matchStart + match[0].length

    // 添加匹配前的内容
    result += escapeHtml(props.content.slice(lastIndex, matchStart))

    // 添加高亮的匹配内容
    const isCurrentMatch = index === (props.currentMatchIndex || 0) - 1
    const highlightClass = isCurrentMatch ? 'search-match-current' : 'search-match'
    const matchId = `search-match-${index}`
    
    result += `<span class="${highlightClass}" id="${matchId}" data-match-index="${index}">${escapeHtml(match[0])}</span>`

    lastIndex = matchEnd
  })

  // 添加剩余内容
  result += escapeHtml(props.content.slice(lastIndex))

  return result
})

// 创建搜索正则表达式
const createSearchRegex = (query: string, options: SearchOptions): RegExp => {
  let pattern = query

  if (!options.useRegex) {
    // 转义正则表达式特殊字符
    pattern = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  }

  if (options.wholeWord) {
    pattern = `\\b${pattern}\\b`
  }

  const flags = 'g' + (options.ignoreCase ? 'i' : '')
  return new RegExp(pattern, flags)
}

// HTML转义
const escapeHtml = (text: string): string => {
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}

// 滚动到指定匹配项
const scrollToMatch = (index: number) => {
  nextTick(() => {
    const matchElement = contentContainer.value?.querySelector(`#search-match-${index}`)
    if (matchElement) {
      matchElement.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
        inline: 'nearest'
      })
      
      // 更新当前匹配索引
      currentIndex.value = index
      emit('matchIndexChanged', index + 1)
    }
  })
}

// 导航到下一个匹配项
const navigateToNext = () => {
  if (matches.value.length === 0) return
  
  const nextIndex = (currentIndex.value + 1) % matches.value.length
  scrollToMatch(nextIndex)
}

// 导航到上一个匹配项
const navigateToPrevious = () => {
  if (matches.value.length === 0) return
  
  const prevIndex = currentIndex.value === 0 
    ? matches.value.length - 1 
    : currentIndex.value - 1
  scrollToMatch(prevIndex)
}

// 重置搜索状态
const resetSearch = () => {
  matches.value = []
  currentIndex.value = 0
  emit('matchesFound', 0)
  emit('matchIndexChanged', 0)
}

// 监听当前匹配索引变化
watch(() => props.currentMatchIndex, (newIndex) => {
  if (newIndex && newIndex > 0 && newIndex <= matches.value.length) {
    scrollToMatch(newIndex - 1)
  }
})

// 监听搜索查询变化
watch([() => props.searchQuery, () => props.searchOptions], () => {
  currentIndex.value = 0
  
  // 如果有搜索结果且启用自动跳转，跳转到第一个匹配项
  nextTick(() => {
    if (matches.value.length > 0 && props.searchOptions.autoJump) {
      scrollToMatch(0)
    }
  })
}, { deep: true })

// 监听内容变化
watch(() => props.content, () => {
  resetSearch()
})

// 暴露方法给父组件
defineExpose({
  navigateToNext,
  navigateToPrevious,
  resetSearch,
  scrollToMatch,
  getMatchCount: () => matches.value.length,
  getCurrentIndex: () => currentIndex.value + 1
})
</script>

<style scoped>
.search-highlighter {
  @apply whitespace-pre-wrap font-mono text-sm leading-relaxed;
}

/* 全局样式 - 需要使用 :deep() 或移到全局CSS */
:deep(.search-match) {
  @apply bg-yellow-200 px-1 rounded;
  background-color: #fef3c7;
  padding: 1px 2px;
  border-radius: 2px;
}

:deep(.search-match-current) {
  @apply bg-orange-300 px-1 rounded;
  background-color: #fed7aa;
  padding: 1px 2px;
  border-radius: 2px;
  box-shadow: 0 0 0 1px #f97316;
}

/* 高亮动画效果 */
:deep(.search-match-current) {
  animation: highlightPulse 0.3s ease-in-out;
}

@keyframes highlightPulse {
  0% {
    background-color: #fed7aa;
  }
  50% {
    background-color: #fb923c;
  }
  100% {
    background-color: #fed7aa;
  }
}

/* 滚动平滑效果 */
.search-highlighter {
  scroll-behavior: smooth;
}

/* 确保容器可滚动 */
.search-highlighter {
  overflow-y: auto;
  max-height: 100%;
}
</style>