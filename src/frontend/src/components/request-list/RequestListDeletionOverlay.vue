<template>
  <!-- 删除确认对话框 -->
  <GConfirm
    :model-value="confirmShow"
    :title="t('request.delete.confirmTitle')"
    type="error"
    confirm-button-type="danger"
    @update:model-value="emit('update:confirm-show', $event)"
    @confirm="emit('confirm')"
  >
    <div class="delete-confirm-content">
      <p>{{ t('request.delete.confirmMessage', { count: selectedCount }) }}</p>
      <p class="text-sm text-gray-600 mt-2">{{ t('request.delete.undoHint') }}</p>

      <!-- 显示将要删除的请求预览 -->
      <div v-if="selectedItems.length <= 5" class="mt-3 p-3 bg-gray-50 rounded border">
        <div class="text-sm font-medium text-gray-700 mb-2">{{ t('request.delete.toBeDeleted') }}</div>
        <div class="space-y-1">
          <div
            v-for="request in selectedItems"
            :key="request.id"
            class="text-xs text-gray-600 truncate"
          >
            {{ request.method }} {{ request.host }}{{ request.url }}
          </div>
        </div>
      </div>
      <div v-else-if="selectedItems.length > 5" class="mt-3 p-3 bg-gray-50 rounded border">
        <div class="text-sm font-medium text-gray-700 mb-2">{{ t('request.delete.toBeDeleted') }}</div>
        <div class="space-y-1">
          <div
            v-for="request in selectedItems.slice(0, 3)"
            :key="request.id"
            class="text-xs text-gray-600 truncate"
          >
            {{ request.method }} {{ request.host }}{{ request.url }}
          </div>
          <div class="text-xs text-gray-500">{{ t('request.delete.moreItems', { count: selectedItems.length - 3 }) }}</div>
        </div>
      </div>
    </div>
  </GConfirm>

  <!-- 删除进度提示 -->
  <div
    v-if="progress.show"
    class="fixed top-4 right-4 bg-white border border-gray-200 rounded-lg shadow-lg p-4 z-50"
  >
    <div class="flex items-center space-x-3">
      <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-500"></div>
      <span class="text-sm text-gray-700">
        {{ t('request.deleting', { current: progress.current, total: progress.total }) }}
      </span>
    </div>
  </div>

  <!-- 撤销删除提示 -->
  <div
    v-if="recentlyDeleted"
    class="fixed bottom-4 left-1/2 transform -translate-x-1/2 bg-gray-800 text-gray-50 rounded-lg shadow-lg p-4 z-50 flex items-center space-x-3"
  >
    <span class="text-sm">{{ t('request.delete.deletedCount', { count: recentlyDeleted.requests.length }) }}</span>
    <button
      @click="emit('undo')"
      class="bg-blue-500 hover:bg-blue-600 text-gray-50 px-3 py-1 rounded text-sm transition-colors"
    >
      {{ t('common.undo') }}
    </button>
    <button
      @click="emit('dismiss')"
      :title="t('request.footer.close')"
      :aria-label="t('request.footer.close')"
      class="text-gray-300 hover:text-gray-50 ml-2"
    >
      <DdClose size="14" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { DdClose } from '@/components/ui/icon/ddCompatIcons'
import { useI18n } from 'vue-i18n'
import type { RequestItem } from '@/services/api'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'

interface Props {
  confirmShow: boolean
  selectedCount: number
  selectedItems: RequestItem[]
  progress: { show: boolean; current: number; total: number }
  recentlyDeleted: { requests: RequestItem[]; timestamp: number } | null
}

defineProps<Props>()

const { t } = useI18n()

const emit = defineEmits<{
  'update:confirm-show': [show: boolean]
  confirm: []
  undo: []
  dismiss: []
}>()
</script>
