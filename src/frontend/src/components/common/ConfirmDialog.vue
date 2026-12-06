<!--
  确认对话框组件
  通用的确认对话框组件
-->
<template>
  <teleport to="body">
    <div 
      class="fixed inset-0 bg-black/50 flex items-center justify-center z-[1000] animate-[fadeIn_0.15s_ease]"
      @click="$emit('cancel')"
    >
      <div 
        class="bg-white rounded-xl shadow-2xl max-w-md w-[90%] animate-[slideIn_0.15s_ease]"
        @click.stop
      >
        <div class="flex items-center justify-between px-6 pt-6">
          <h3 class="text-lg font-semibold text-gray-900 m-0">{{ title }}</h3>
          <button
            class="bg-transparent border-none text-gray-500 cursor-pointer p-1 rounded transition-colors hover:bg-gray-100 hover:text-gray-700"
            @click="$emit('cancel')"
            :title="t('common.dialog.close')"
            :aria-label="t('common.dialog.close')"
          >
            <RiCloseLine size="16" />
          </button>
        </div>
        
        <div class="flex p-6 gap-4">
          <div class="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-xl" :class="iconClasses">
            <RiErrorWarningLine v-if="type === 'warning'" size="20" />
            <RiCloseCircleLine v-else-if="type === 'danger'" size="20" />
            <RiCheckboxCircleLine v-else-if="type === 'success'" size="20" />
            <RiInformationLine v-else size="20" />
          </div>
          <div class="flex-1 min-w-0">
            <p class="text-gray-700 text-sm leading-relaxed m-0">{{ message }}</p>
            <div v-if="details" class="text-gray-500 text-xs mt-2 leading-snug">{{ details }}</div>
          </div>
        </div>
        
        <div class="flex justify-end gap-3 px-6 pb-6">
          <button 
            class="px-4 py-2 rounded-md text-sm font-medium cursor-pointer transition-all border bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100 hover:border-gray-400"
            @click="$emit('cancel')"
          >
            {{ displayCancelText }}
          </button>
          <button 
            class="px-4 py-2 rounded-md text-sm font-medium cursor-pointer transition-all border border-transparent"
            :class="confirmButtonClasses"
            @click="$emit('confirm')"
          >
            {{ displayConfirmText }}
          </button>
        </div>
      </div>
    </div>
  </teleport>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import { RiCloseLine, RiErrorWarningLine, RiCloseCircleLine, RiCheckboxCircleLine, RiInformationLine } from '@remixicon/vue'

interface Props {
  title: string
  message: string
  details?: string
  type?: 'info' | 'warning' | 'danger' | 'success'
  confirmText?: string
  cancelText?: string
}

interface Emits {
  (e: 'confirm'): void
  (e: 'cancel'): void
}

const { t } = useI18n()

const props = withDefaults(defineProps<Props>(), {
  type: 'info',
  confirmText: undefined,
  cancelText: undefined
})

defineEmits<Emits>()

const displayConfirmText = computed(() => props.confirmText || t('common.dialog.confirm'))
const displayCancelText = computed(() => props.cancelText || t('common.dialog.cancel'))

const iconClasses = computed(() => {
  switch (props.type) {
    case 'warning':
      return 'bg-yellow-100 text-yellow-600'
    case 'danger':
      return 'bg-red-100 text-red-600'
    case 'success':
      return 'bg-green-100 text-green-600'
    default:
      return 'bg-blue-100 text-blue-600'
  }
})

const confirmButtonClasses = computed(() => {
  switch (props.type) {
    case 'danger':
      return 'bg-red-600 text-on-accent hover:bg-red-700'
    case 'warning':
      return 'bg-yellow-600 text-on-accent hover:bg-yellow-700'
    case 'success':
      return 'bg-green-600 text-on-accent hover:bg-green-700'
    default:
      return 'bg-blue-600 text-on-accent hover:bg-blue-700'
  }
})
</script>

<style scoped>
@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes slideIn {
  from { 
    opacity: 0;
    transform: scale(0.95) translateY(-10px);
  }
  to { 
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}
</style>