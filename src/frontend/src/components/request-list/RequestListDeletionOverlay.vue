<template>
  <!-- 删除确认对话框 -->
  <GConfirm
    :model-value="confirmShow"
    title="确认删除"
    type="error"
    confirm-button-type="danger"
    @update:model-value="emit('update:confirm-show', $event)"
    @confirm="emit('confirm')"
  >
    <div class="delete-confirm-content">
      <p>确定要删除选中的 <strong>{{ selectedCount }}</strong> 个请求吗？</p>
      <p class="text-sm text-gray-600 mt-2">删除后将有30秒的撤销时间。</p>

      <!-- 显示将要删除的请求预览 -->
      <div v-if="selectedItems.length <= 5" class="mt-3 p-3 bg-gray-50 rounded border">
        <div class="text-sm font-medium text-gray-700 mb-2">将要删除的请求：</div>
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
        <div class="text-sm font-medium text-gray-700 mb-2">将要删除的请求：</div>
        <div class="space-y-1">
          <div
            v-for="request in selectedItems.slice(0, 3)"
            :key="request.id"
            class="text-xs text-gray-600 truncate"
          >
            {{ request.method }} {{ request.host }}{{ request.url }}
          </div>
          <div class="text-xs text-gray-500">... 还有 {{ selectedItems.length - 3 }} 个请求</div>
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
        正在删除请求... ({{ progress.current }}/{{ progress.total }})
      </span>
    </div>
  </div>

  <!-- 撤销删除提示 -->
  <div
    v-if="recentlyDeleted"
    class="fixed bottom-4 left-1/2 transform -translate-x-1/2 bg-gray-800 text-white rounded-lg shadow-lg p-4 z-50 flex items-center space-x-3"
  >
    <span class="text-sm">已删除 {{ recentlyDeleted.requests.length }} 个请求</span>
    <button
      @click="emit('undo')"
      class="bg-blue-500 hover:bg-blue-600 text-white px-3 py-1 rounded text-sm transition-colors"
    >
      撤销
    </button>
    <button
      @click="emit('dismiss')"
      title="关闭"
      aria-label="关闭"
      class="text-gray-300 hover:text-white ml-2"
    >
      <RiCloseLine size="14" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { RiCloseLine } from '@remixicon/vue'
import type { RequestItem } from '@/services/api'
import GConfirm from '../ui/feedback/GConfirm.vue'

interface Props {
  confirmShow: boolean
  selectedCount: number
  selectedItems: RequestItem[]
  progress: { show: boolean; current: number; total: number }
  recentlyDeleted: { requests: RequestItem[]; timestamp: number } | null
}

defineProps<Props>()

const emit = defineEmits<{
  'update:confirm-show': [show: boolean]
  confirm: []
  undo: []
  dismiss: []
}>()
</script>
