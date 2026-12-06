<template>
  <div 
    v-if="show"
    class="fixed z-50 bg-white rounded-lg shadow-xl border border-gray-200 min-w-[320px]"
    :style="{ left: x + 'px', top: y + 'px' }"
    @click.stop
    @contextmenu.prevent
  >
    <!-- 标题栏 -->
    <div class="flex items-center justify-between p-3 border-b border-gray-100">
      <div class="flex items-center gap-2">
        <RiEditLine size="16" />
        <span class="font-medium text-gray-800">编辑备注</span>
      </div>
      <button @click="$emit('close')" class="text-gray-400 hover:text-gray-600 transition-colors" title="关闭" aria-label="关闭">
        <RiCloseLine size="16" />
      </button>
    </div>

    <!-- 备注编辑区域 -->
    <div class="p-4">
      <!-- 输入框 -->
      <div class="mb-4">
        <textarea
          ref="textareaRef"
          v-model="noteText"
          placeholder="请输入备注内容..."
          class="w-full px-3 py-2 border border-gray-300 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          rows="3"
          @keydown.enter.exact="handleConfirm"
          @keydown.escape="$emit('close')"
        ></textarea>
      </div>

      <!-- 字数统计 -->
      <div class="flex items-center justify-between mb-4 text-xs text-gray-500">
        <span>{{ noteText.length }}/200 字符</span>
        <span>回车键保存，ESC键取消</span>
      </div>

      <!-- 预览 -->
      <div v-if="noteText.trim()" class="mb-4 p-2 bg-gray-50 rounded border">
        <div class="flex items-start gap-2">
          <RiEyeLine size="14" class="mt-0.5 text-gray-400" />
          <div>
            <div class="text-xs text-gray-500 mb-1">预览:</div>
            <div class="text-sm text-gray-700">{{ noteText.trim() }}</div>
          </div>
        </div>
      </div>

      <!-- 操作按钮 -->
      <div class="flex gap-2">
        <button
          @click="handleConfirm"
          :disabled="!noteText.trim()"
          class="flex-1 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-300 text-on-accent px-3 py-2 rounded text-sm font-medium transition-colors"
        >
          保存
        </button>
        <button
          @click="$emit('close')"
          class="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-2 rounded text-sm font-medium transition-colors"
        >
          取消
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, nextTick } from 'vue'
import { RiEditLine, RiCloseLine, RiEyeLine } from '@remixicon/vue'

interface Props {
  show: boolean
  x: number
  y: number
  initialNote?: string
}

interface Emits {
  (e: 'close'): void
  (e: 'confirm', note: string): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const noteText = ref(props.initialNote || '')
const textareaRef = ref<HTMLTextAreaElement>()

// 监听显示状态，自动聚焦
watch(() => props.show, (show) => {
  if (show) {
    nextTick(() => {
      textareaRef.value?.focus()
      textareaRef.value?.select()
    })
  }
})

// 监听初始备注变化
watch(() => props.initialNote, (newNote) => {
  noteText.value = newNote || ''
})

const handleConfirm = () => {
  if (noteText.value.trim()) {
    emit('confirm', noteText.value.trim())
  }
}
</script>

<style scoped>
/* 自定义滚动条样式 */
textarea::-webkit-scrollbar {
  width: 4px;
}

textarea::-webkit-scrollbar-track {
  background: rgb(var(--c-gray-100));
  border-radius: 2px;
}

textarea::-webkit-scrollbar-thumb {
  background: rgb(var(--c-gray-300));
  border-radius: 2px;
}

textarea::-webkit-scrollbar-thumb:hover {
  background: rgb(var(--c-gray-400));
}
</style>