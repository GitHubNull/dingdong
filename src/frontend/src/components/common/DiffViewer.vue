<template>
  <!-- 使用GCard组合组件替代自定义CSS -->
  <GCard class="h-full border border-gray-200 rounded-md overflow-hidden">
    <!-- 头部控制 - 使用GCard的header插槽 -->
    <template #header>
      <div class="flex items-center justify-between p-4 bg-gray-50 border-b border-gray-200">
        <div>
          <h3 class="text-base font-medium text-gray-900 mb-2">{{ t('common.diff.title') }}</h3>
          <div class="flex items-center gap-3 text-sm text-gray-600">
            <span>{{ t('common.diff.original') }}</span>
            <span class="font-semibold text-gray-500">vs</span>
            <span>{{ t('common.diff.replayed') }}</span>
          </div>
        </div>
        
        <div class="flex gap-2">
          <GButton 
            :variant="viewMode === 'split' ? 'primary' : 'secondary'"
            size="sm"
            icon="columns"
            @click="viewMode = 'split'"
          >
            {{ t('common.diff.split') }}
          </GButton>
          <GButton 
            :variant="viewMode === 'unified' ? 'primary' : 'secondary'"
            size="sm"
            icon="align-left"
            @click="viewMode = 'unified'"
          >
            {{ t('common.diff.unified') }}
          </GButton>
          <GButton 
            :variant="showLineNumbers ? 'primary' : 'secondary'"
            size="sm"
            icon="list-ol"
            @click="showLineNumbers = !showLineNumbers"
          >
            {{ t('common.diff.lineNumbers') }}
          </GButton>
        </div>
      </div>
    </template>

    <!-- 分屏视图 - 使用Tailwind布局替代CSS -->
    <div v-if="viewMode === 'split'" class="flex flex-1 overflow-hidden">
      <!-- 左侧面板 - 使用GCard组合 -->
      <GCard class="flex-1 flex flex-col overflow-hidden">
        <template #header>
          <div class="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-200 text-sm">
            <span class="font-semibold text-gray-700">{{ t('common.diff.original') }}</span>
            <span class="text-gray-600 font-mono">{{ formatSize(originalText.length) }}</span>
          </div>
        </template>
        <div class="flex-1 overflow-auto">
          <pre class="m-0 p-4 font-mono text-sm leading-relaxed whitespace-pre-wrap break-all bg-red-50" v-html="highlightedOriginal"></pre>
        </div>
      </GCard>
      
      <!-- 分割线 -->
      <div class="w-px bg-gray-200"></div>
      
      <!-- 右侧面板 - 使用GCard组合 -->
      <GCard class="flex-1 flex flex-col overflow-hidden">
        <template #header>
          <div class="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-200 text-sm">
            <span class="font-semibold text-gray-700">{{ t('common.diff.replayed') }}</span>
            <span class="text-gray-600 font-mono">{{ formatSize(newText.length) }}</span>
          </div>
        </template>
        <div class="flex-1 overflow-auto">
          <pre class="m-0 p-4 font-mono text-sm leading-relaxed whitespace-pre-wrap break-all bg-green-50" v-html="highlightedNew"></pre>
        </div>
      </GCard>
    </div>

    <!-- 统一视图 - 使用Tailwind布局 -->
    <div v-if="viewMode === 'unified'" class="flex-1 overflow-hidden">
      <div class="h-full overflow-auto">
        <pre class="m-0 p-4 font-mono text-sm leading-relaxed whitespace-pre-wrap break-all bg-gray-50" v-html="unifiedDiff"></pre>
      </div>
    </div>

    <!-- 差异统计 - 使用GCard的footer插槽 -->
    <template #footer>
      <div class="flex items-center gap-6 px-4 py-3 bg-gray-50 border-t border-gray-200 text-sm">
        <div class="flex items-center gap-2 text-green-600">
          <RiAddLine size="16" />
          <span>+{{ stats.added }}</span>
          <span class="text-gray-600 text-xs">{{ t('ui.diff.added') }}</span>
        </div>
        <div class="flex items-center gap-2 text-red-600">
          <RiSubtractLine size="16" />
          <span>-{{ stats.removed }}</span>
          <span class="text-gray-600 text-xs">{{ t('ui.diff.removed') }}</span>
        </div>
        <div class="flex items-center gap-2 text-yellow-600">
          <RiEditLine size="16" />
          <span>{{ stats.modified }}</span>
          <span class="text-gray-600 text-xs">{{ t('ui.diff.modified') }}</span>
        </div>
        <div class="flex items-center gap-2 text-blue-600">
          <RiPercentLine size="16" />
          <span>{{ stats.similarity.toFixed(1) }}%</span>
          <span class="text-gray-600 text-xs">{{ t('ui.diff.similarity') }}</span>
        </div>
      </div>
    </template>
  </GCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed } from 'vue'
import GCard from '@/components/ui/display/GCard.vue'
import GButton from '@/components/ui/basic/GButton.vue'
import { RiAddLine, RiSubtractLine, RiEditLine, RiPercentLine } from '@remixicon/vue'

// Props
const { t } = useI18n()

const props = defineProps<{
  originalText: string
  newText: string
}>()

// 响应式数据
const viewMode = ref<'split' | 'unified'>('split')
const showLineNumbers = ref(true)

// 计算属性
const diffLines = computed(() => {
  return computeDiff(props.originalText, props.newText)
})

const highlightedOriginal = computed(() => {
  return highlightText(props.originalText, 'original')
})

const highlightedNew = computed(() => {
  return highlightText(props.newText, 'new')
})

const unifiedDiff = computed(() => {
  return generateUnifiedDiff(diffLines.value)
})

const stats = computed(() => {
  return calculateStats(diffLines.value)
})

// 方法
const computeDiff = (original: string, newText: string) => {
  const originalLines = original.split('\n')
  const newLines = newText.split('\n')
  const diffResult = []
  
  // 简化的LCS算法实现
  const lcs = longestCommonSubsequence(originalLines, newLines)
  
  let i = 0, j = 0, k = 0
  
  while (i < originalLines.length || j < newLines.length) {
    if (k < lcs.length && i < originalLines.length && originalLines[i] === lcs[k]) {
      // 相同行
      diffResult.push({
        type: 'equal',
        originalLine: originalLines[i],
        newLine: newLines[j],
        originalIndex: i,
        newIndex: j
      })
      i++
      j++
      k++
    } else if (i < originalLines.length && (k >= lcs.length || originalLines[i] !== lcs[k])) {
      // 删除的行
      diffResult.push({
        type: 'removed',
        originalLine: originalLines[i],
        originalIndex: i
      })
      i++
    } else {
      // 新增的行
      diffResult.push({
        type: 'added',
        newLine: newLines[j],
        newIndex: j
      })
      j++
    }
  }
  
  return diffResult
}

const longestCommonSubsequence = (arr1: string[], arr2: string[]) => {
  const m = arr1.length
  const n = arr2.length
  const dp = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0))
  
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (arr1[i - 1] === arr2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1])
      }
    }
  }
  
  // 回溯构建LCS
  const lcs = []
  let i = m, j = n
  while (i > 0 && j > 0) {
    if (arr1[i - 1] === arr2[j - 1]) {
      lcs.unshift(arr1[i - 1])
      i--
      j--
    } else if (dp[i - 1][j] > dp[i][j - 1]) {
      i--
    } else {
      j--
    }
  }
  
  return lcs
}

const highlightText = (text: string, _type: 'original' | 'new') => {
  const lines = text.split('\n')
  const highlightedLines = lines.map((line, index) => {
    const lineNumber = showLineNumbers.value ? 
      `<span class="text-gray-400 mr-4 select-none">${(index + 1).toString().padStart(4, ' ')}</span>` : ''
    const escapedLine = escapeHtml(line)
    return `${lineNumber}<span class="text-gray-700">${escapedLine}</span>`
  })
  
  return highlightedLines.join('\n')
}

const generateUnifiedDiff = (diffLines: any[]) => {
  return diffLines.map(line => {
    const lineNumber = showLineNumbers.value ? 
      `<span class="text-gray-400 mr-4 select-none">${(line.originalIndex || line.newIndex || 0) + 1}</span>` : ''
    
    if (line.type === 'equal') {
      const escapedLine = escapeHtml(line.originalLine)
      return `${lineNumber}<span class="diff-line-equal">${escapedLine}</span>`
    } else if (line.type === 'removed') {
      const escapedLine = escapeHtml(line.originalLine)
      return `${lineNumber}<span class="diff-line-removed">-${escapedLine}</span>`
    } else if (line.type === 'added') {
      const escapedLine = escapeHtml(line.newLine)
      return `${lineNumber}<span class="diff-line-added">+${escapedLine}</span>`
    }
    return ''
  }).join('\n')
}

const calculateStats = (diffLines: any[]) => {
  let added = 0
  let removed = 0
  let modified = 0
  let equal = 0
  
  diffLines.forEach(line => {
    if (line.type === 'added') added++
    else if (line.type === 'removed') removed++
    else if (line.type === 'equal') equal++
  })
  
  modified = Math.min(added, removed)
  const total = Math.max(diffLines.length, 1)
  const similarity = (equal / total) * 100
  
  return { added, removed, modified, similarity }
}

const formatSize = (size: number) => {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

const escapeHtml = (text: string) => {
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}
</script>

