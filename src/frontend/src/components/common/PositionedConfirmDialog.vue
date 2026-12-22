<template>
  <!-- 标准模式：无定位需求时使用 GConfirm -->
  <GConfirm
    v-if="!position"
    v-model="localShow"
    :content="message"
    :confirm-text="confirmText"
    :cancel-text="cancelText"
    type="warning"
    confirm-button-type="danger"
    :close-on-click-overlay="true"
    @confirm="handleConfirm"
    @cancel="handleCancel"
    @close="handleClose"
  />
  
  <!-- 定位模式：需要特殊定位时使用纯 TailwindCSS 实现 -->
  <teleport v-else-if="show" to="body">
    <div 
      class="fixed inset-0 z-[10000] bg-black bg-opacity-10 flex items-center justify-center"
      @click="handleCancel"
    >
      <div 
        class="absolute bg-white rounded-lg shadow-2xl p-4 min-w-[200px] max-w-[300px] border border-gray-200 animate-[fadeIn_0.15s_ease-out]"
        :style="dialogStyle"
        @click.stop
      >
        <div class="text-center text-gray-700 text-sm leading-relaxed mb-4">{{ message }}</div>
        <div class="flex gap-2 justify-center">
          <button 
            class="px-3 py-1.5 bg-gray-100 text-gray-700 rounded transition-colors hover:bg-gray-200 text-sm min-w-[60px] focus:outline-none focus:ring-2 focus:ring-gray-500"
            @click="handleCancel"
          >
            {{ cancelText }}
          </button>
          <button 
            class="px-3 py-1.5 bg-red-600 text-on-accent rounded transition-colors hover:bg-red-700 text-sm min-w-[60px] focus:outline-none focus:ring-2 focus:ring-red-500"
            @click="handleConfirm"
          >
            {{ confirmText }}
          </button>
        </div>
      </div>
    </div>
  </teleport>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'

interface Props {
  show: boolean
  message: string
  position?: { x: number; y: number }
  confirmText?: string
  cancelText?: string
  placement?: 'top' | 'bottom' | 'center'
}

const props = withDefaults(defineProps<Props>(), {
  confirmText: '确定',
  cancelText: '取消',
  placement: 'top'
})

const emit = defineEmits<{
  confirm: []
  cancel: []
  close: []
}>()

// 使用 localShow 来同步 GConfirm 的状态
const localShow = ref(props.show)

watch(() => props.show, (newVal) => {
  localShow.value = newVal
})

watch(localShow, (newVal) => {
  if (!newVal && props.show) {
    emit('close')
  }
})

const dialogStyle = computed(() => {
  if (!props.position) {
    // 默认居中显示
    return {
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)'
    }
  }

  const { x, y } = props.position
  let transform = 'translate(-50%, -100%)'
  let top = y + 'px'

  switch (props.placement) {
    case 'bottom':
      transform = 'translate(-50%, 0%)'
      top = (y + 10) + 'px'
      break
    case 'center':
      transform = 'translate(-50%, -50%)'
      break
    case 'top':
    default:
      transform = 'translate(-50%, -100%)'
      top = (y - 10) + 'px'
      break
  }

  return {
    left: x + 'px',
    top,
    transform
  }
})

const handleConfirm = () => {
  emit('confirm')
  emit('close')
}

const handleCancel = () => {
  emit('cancel')
  emit('close')
}

const handleClose = () => {
  emit('close')
}
</script>

<style scoped>
@keyframes fadeIn {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
</style>