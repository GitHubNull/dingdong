<template>
  <div class="shrink-0 flex items-center justify-between gap-2 px-2 py-1.5 border-t border-gray-200">
    <div class="flex min-w-0 items-center gap-1.5">
      <GDropdown placement="top-start">
        <template #trigger>
          <GButton variant="toolbar" size="xs" icon-only :loading="exporting" title="导出当前页为 XLSX" aria-label="导出当前页为 XLSX">
            <template #icon><RiFileExcel2Line size="14" /></template>
          </GButton>
        </template>
        <GDropdownItem :disabled="exporting || pageRowsCount === 0" @click="emit('export', false)">
          导出当前页全部（{{ pageRowsCount }} 行）
        </GDropdownItem>
        <GDropdownItem :disabled="exporting || selectedOnPageCount === 0" @click="emit('export', true)">
          仅导出选中（{{ selectedOnPageCount }} 行）
        </GDropdownItem>
      </GDropdown>

      <GDropdown placement="top-start">
        <template #trigger>
          <GButton variant="toolbar" size="xs" icon-only :loading="capturing" title="截图当前页表格" aria-label="截图当前页表格">
            <template #icon><RiScreenshotLine size="14" /></template>
          </GButton>
        </template>
        <GDropdownItem :disabled="capturing || pageRowsCount === 0" @click="emit('save-screenshot')">
          另存为 PNG
        </GDropdownItem>
        <GDropdownItem :disabled="capturing || pageRowsCount === 0" @click="emit('copy-screenshot')">
          复制到剪贴板
        </GDropdownItem>
      </GDropdown>

      <div v-if="updating || unevaluatedCount || failedCount || error || warnings.length" class="flex min-w-0 items-center gap-2 text-xs">
        <span v-if="updating" class="text-blue-600">远程过滤更新中</span>
        <span v-if="unevaluatedCount" class="text-gray-500">{{ unevaluatedCount }} 项待评估</span>
        <span v-if="failedCount" class="text-amber-600">{{ failedCount }} 项未评估</span>
        <button v-if="warnings.length" type="button" class="text-amber-600 hover:underline" :title="warnings.join('\n')" @click="detailsOpen = true">
          {{ warnings.length }} 条警告
        </button>
        <button v-if="error" type="button" class="max-w-[24rem] truncate text-left text-red-600 hover:underline" :title="error" @click="detailsOpen = true">
          {{ error }}
        </button>
        <GButton v-if="failedCount || error" variant="secondary" size="xs" @click="emit('retry')">重试</GButton>
      </div>
    </div>

    <GPagination
      :current="currentPage"
      :page-size="pageSize"
      :total="total"
      :page-size-options="[50, 100, 200, 500]"
      size="small"
      show-size-changer
      show-total
      @change="emit('page-change', $event)"
      @page-size-change="emit('page-size-change', $event)"
    />

    <GModal v-model="detailsOpen" title="过滤警告" size="large">
      <div class="space-y-3 text-sm">
        <p v-if="error" class="rounded bg-red-50 p-3 text-red-700 whitespace-pre-wrap break-words">{{ error }}</p>
        <p v-for="(warning, index) in warnings" :key="index" class="rounded bg-amber-50 p-3 font-mono text-xs text-amber-800 whitespace-pre-wrap break-words">
          {{ warning }}
        </p>
        <p class="text-xs text-gray-500">失败的请求不会被当作匹配；修复后点击列表底部的“重试”重新评估。</p>
      </div>
      <template #footer>
        <GButton size="sm" @click="detailsOpen = false">关闭</GButton>
      </template>
    </GModal>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RiFileExcel2Line, RiScreenshotLine } from '@remixicon/vue'
import GPagination from '../ui/navigation/GPagination.vue'
import GButton from '../ui/basic/GButton.vue'
import GDropdown from '../ui/feedback/GDropdown.vue'
import GDropdownItem from '../ui/feedback/GDropdownItem.vue'
import GModal from '../ui/feedback/GModal.vue'

const detailsOpen = ref(false)

withDefaults(defineProps<{
  exporting: boolean
  capturing: boolean
  selectedOnPageCount: number
  pageRowsCount: number
  currentPage: number
  pageSize: number
  total: number
  updating?: boolean
  unevaluatedCount?: number
  failedCount?: number
  error?: string | null
  warnings?: string[]
}>(), {
  updating: false,
  unevaluatedCount: 0,
  failedCount: 0,
  error: null,
  warnings: () => []
})

const emit = defineEmits<{
  export: [selectedOnly: boolean]
  'save-screenshot': []
  'copy-screenshot': []
  'page-change': [page: number]
  'page-size-change': [size: number]
  retry: []
}>()
</script>
