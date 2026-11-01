<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FilterScript } from '@/services/api'
import GButton from '@/components/ui/basic/GButton.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import { RiDeleteBinLine, RiFileCodeLine, RiPlayLine, RiRefreshLine, RiStopLine } from '@remixicon/vue'

const props = withDefaults(defineProps<{
  scripts: FilterScript[]
  selectedId?: string
  loading?: boolean
}>(), { selectedId: '', loading: false })
const emit = defineEmits<{
  load: [script: FilterScript]
  toggleEnabled: [script: FilterScript]
  delete: [script: FilterScript]
  refresh: []
}>()

const query = ref('')
const filteredScripts = computed(() => {
  const term = query.value.trim().toLowerCase()
  if (!term) return props.scripts
  return props.scripts.filter(script => `${script.name}\n${script.source}`.toLowerCase().includes(term))
})
function formatUpdatedAt(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('zh-CN', { hour12: false })
}
</script>

<template>
  <aside class="script-library" aria-label="Go 脚本库">
    <div class="library-header">
      <div><strong>脚本库</strong><span>{{ scripts.length }} 项</span></div>
      <GButton variant="icon" size="sm" icon-only title="刷新脚本库" :disabled="loading" @click="emit('refresh')">
        <template #icon><RiRefreshLine size="15" /></template>
      </GButton>
    </div>
    <GInput v-model="query" size="sm" placeholder="搜索名称或源码" clearable />

    <div class="library-list" :aria-busy="loading">
      <p v-if="loading" class="library-empty">正在读取脚本库…</p>
      <p v-else-if="scripts.length === 0" class="library-empty">脚本库为空，保存当前脚本后会显示在这里。</p>
      <p v-else-if="filteredScripts.length === 0" class="library-empty">没有匹配“{{ query }}”的脚本。</p>
      <div v-for="script in filteredScripts" v-else :key="script.id" class="library-item"
        :class="{ selected: selectedId === script.id }">
        <button type="button" class="script-load" :title="`载入 ${script.name}`" @click="emit('load', script)">
          <RiFileCodeLine size="17" />
          <span class="script-copy"><strong>{{ script.name }}</strong>
            <small>{{ formatUpdatedAt(script.updatedAt) || '未记录更新时间' }}</small></span>
          <span class="load-label">载入</span>
        </button>
        <GButton variant="icon" size="sm" icon-only class="script-enabled-toggle"
          :class="{ active: script.enabled }" :title="script.enabled ? `停用 ${script.name}` : `启用 ${script.name}`"
          :disabled="loading" @click="emit('toggleEnabled', script)">
          <template #icon><RiStopLine v-if="script.enabled" size="15" /><RiPlayLine v-else size="15" /></template>
        </GButton>
        <GButton variant="icon" size="sm" icon-only :title="`删除 ${script.name}`" :disabled="loading"
          @click="emit('delete', script)">
          <template #icon><RiDeleteBinLine size="14" /></template>
        </GButton>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.script-library { @apply flex min-h-0 flex-col gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3; }
.library-header { @apply flex items-center justify-between; }
.library-header > div { @apply flex items-center gap-2 text-sm text-gray-800; }
.library-header span { @apply text-xs font-normal text-gray-400; }
.library-list { @apply flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto; }
.library-empty { @apply rounded-lg border border-dashed border-gray-300 p-4 text-center text-xs leading-5 text-gray-500; }
.library-item { @apply flex items-center gap-1 rounded-lg border border-gray-200 bg-white pr-1 transition-colors hover:border-blue-300; }
.library-item.selected { @apply border-blue-400 bg-blue-50; }
.script-load { @apply flex min-w-0 flex-1 items-center gap-2 border-0 bg-transparent p-2 text-left text-gray-500; }
.script-copy { @apply flex min-w-0 flex-1 flex-col; }
.script-copy strong { @apply truncate text-xs font-medium text-gray-800; }
.script-copy small { @apply truncate text-[10px] text-gray-400; }
.load-label { @apply text-xs text-blue-600 opacity-0 transition-opacity; }
.script-load:hover .load-label { @apply opacity-100; }
.script-enabled-toggle { @apply text-gray-400; }
.script-enabled-toggle.active { @apply bg-green-50 text-green-600 hover:bg-green-100 hover:text-green-700; }
</style>
