<template>
  <div class="shrink-0 flex items-center justify-between gap-2 px-2 py-1.5 border-t border-gray-200">
    <div class="flex min-w-0 items-center gap-1.5">
      <GDropdown placement="top-start">
        <template #trigger>
          <GButton variant="toolbar" size="xs" icon-only :loading="exporting" :title="t('request.footer.exportPageTitle')" :aria-label="t('request.footer.exportPageTitle')">
            <template #icon><DdFileExcel size="14" /></template>
          </GButton>
        </template>
        <GDropdownItem :disabled="exporting || pageRowsCount === 0" @click="emit('export', false)">
          {{ t('request.footer.exportPageAll', { count: pageRowsCount }) }}
        </GDropdownItem>
        <GDropdownItem :disabled="exporting || selectedOnPageCount === 0" @click="emit('export', true)">
          {{ t('request.footer.exportSelected', { count: selectedOnPageCount }) }}
        </GDropdownItem>
      </GDropdown>

      <GDropdown placement="top-start">
        <template #trigger>
          <GButton variant="toolbar" size="xs" icon-only :loading="capturing" :title="t('request.footer.screenshotTitle')" :aria-label="t('request.footer.screenshotTitle')">
            <template #icon><DdScreenshot size="14" /></template>
          </GButton>
        </template>
        <GDropdownItem :disabled="capturing || pageRowsCount === 0" @click="emit('save-screenshot')">
          {{ t('request.footer.savePng') }}
        </GDropdownItem>
        <GDropdownItem :disabled="capturing || pageRowsCount === 0" @click="emit('copy-screenshot')">
          {{ t('request.footer.copyClipboard') }}
        </GDropdownItem>
      </GDropdown>

      <div v-if="updating || unevaluatedCount || failedCount || error || warnings.length" class="flex min-w-0 items-center gap-2 text-xs">
        <span v-if="updating" class="text-blue-600">{{ t('request.footer.remoteUpdating') }}</span>
        <span v-if="unevaluatedCount" class="text-gray-500">{{ t('request.footer.pendingItems', { count: unevaluatedCount }) }}</span>
        <span v-if="failedCount" class="text-amber-600">{{ t('request.footer.failedItems', { count: failedCount }) }}</span>
        <button v-if="warnings.length" type="button" class="text-amber-600 hover:underline" :title="warnings.join('\n')" @click="detailsOpen = true">
          {{ t('request.footer.warningsCount', { count: warnings.length }) }}
        </button>
        <button v-if="error" type="button" class="max-w-[24rem] truncate text-left text-red-600 hover:underline" :title="error" @click="detailsOpen = true">
          {{ error }}
        </button>
        <GButton v-if="failedCount || error" variant="secondary" size="xs" @click="emit('retry')">{{ t('request.footer.retry') }}</GButton>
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

    <GModal v-model="detailsOpen" :title="t('request.footer.filterWarningsTitle')" size="large">
      <div class="space-y-3 text-sm">
        <p v-if="error" class="rounded bg-red-50 p-3 text-red-700 whitespace-pre-wrap break-words">{{ error }}</p>
        <p v-for="(warning, index) in warnings" :key="index" class="rounded bg-amber-50 p-3 font-mono text-xs text-amber-800 whitespace-pre-wrap break-words">
          {{ warning }}
        </p>
        <p class="text-xs text-gray-500">{{ t('request.footer.failedHint') }}</p>
      </div>
      <template #footer>
        <GButton size="sm" @click="detailsOpen = false">{{ t('request.footer.close') }}</GButton>
      </template>
    </GModal>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdFileExcel, DdScreenshot } from '@/components/ui/icon/ddCompatIcons'
import GPagination from 'dingdong-ui/components/navigation/GPagination.vue'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GDropdown from 'dingdong-ui/components/feedback/GDropdown.vue'
import GDropdownItem from 'dingdong-ui/components/feedback/GDropdownItem.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'

const { t } = useI18n()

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
