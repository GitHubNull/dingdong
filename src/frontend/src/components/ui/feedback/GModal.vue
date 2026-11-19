<template>
  <Teleport to="body">
    <Transition name="modal" appear>
      <div
        v-if="modelValue"
        class="g-modal-overlay"
        :class="{ 'g-modal-overlay--fullscreen': size === 'fullscreen' }"
        @click="handleOverlayClick"
      >
        <div class="g-modal-container">
          <div ref="modalEl" :class="modalClasses" :style="modalStyle" @click.stop>
            <!-- Header -->
            <div
              v-if="$slots.header || title || closable"
              class="g-modal__header"
              :class="{ 'g-modal__header--draggable': draggable }"
              @pointerdown="onDragStart"
            >
              <div class="g-modal__title">
                <slot name="header">
                  <h3 v-if="title">{{ title }}</h3>
                </slot>
              </div>
              <div class="g-modal__header-actions">
                <slot name="header-actions"></slot>
                <button
                  v-if="closable"
                  class="g-modal__close"
                  :title="t('ui.modal.close')"
                  :aria-label="t('ui.modal.close')"
                  @click="handleClose"
                >
                  <RiCloseLine size="16" />
                </button>
              </div>
            </div>

            <!-- Body -->
            <div class="g-modal__body" :class="bodyClass">
              <slot></slot>
            </div>

            <!-- Footer -->
            <div v-if="$slots.footer" class="g-modal__footer">
              <slot name="footer"></slot>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RiCloseLine } from '@remixicon/vue'
import { useModalDrag } from './composables/useModalDrag'

interface Props {
  modelValue: boolean
  title?: string
  width?: string | number
  height?: string | number
  closable?: boolean
  maskClosable?: boolean
  closeOnEscape?: boolean
  destroyOnClose?: boolean
  size?: 'small' | 'medium' | 'large' | 'xlarge' | 'fullscreen'
  bodyClass?: string
  compact?: boolean
  /** 仅压缩页头内边距，不影响正文与页脚 */
  compactHeader?: boolean
  /** 按住页头可拖动弹窗位置（基线+delta，边界钳制防止拖出屏幕） */
  draggable?: boolean
}

const { t } = useI18n()

const props = withDefaults(defineProps<Props>(), {
  closable: true,
  maskClosable: true,
  closeOnEscape: true,
  destroyOnClose: false,
  size: 'medium',
  compact: false,
  compactHeader: false,
  draggable: false
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  close: []
  open: []
}>()

const modalClasses = computed(() => {
  const baseClasses = [
    'g-modal',
    'bg-white rounded-lg shadow-2xl transform transition-all',
    ...(props.compact ? ['g-modal--compact'] : []),
    ...(props.compactHeader ? ['g-modal--compact-header'] : [])
  ]

  // Size classes
  const sizeClasses = {
    small: 'w-96 max-w-sm',
    medium: 'w-[32rem] max-w-md',
    large: 'w-[48rem] max-w-2xl',
    xlarge: 'w-[88rem] max-w-[95vw] h-[85vh]',
    fullscreen: 'w-full h-full max-w-none rounded-none'
  }

  const classes = [...baseClasses]
  if (!props.width && !props.height) {
    classes.push(sizeClasses[props.size])
    if (props.size === 'fullscreen') {
      classes.push('g-modal--fullscreen')
    }
  }
  return classes.join(' ')
})

// 运行时动态宽高必须用内联样式；动态拼接的 Tailwind 任意值类不会被编译
const modalStyle = computed(() => {
  const style: Record<string, string> = {}
  if (props.width) {
    style.width = typeof props.width === 'number' ? `${props.width}px` : props.width
    style.maxWidth = '95vw'
  }
  if (props.height) style.height = typeof props.height === 'number' ? `${props.height}px` : props.height
  // (0,0) 时不写 transform，保留进场动画
  if (dragX.value !== 0 || dragY.value !== 0) {
    style.transform = `translate(${dragX.value}px, ${dragY.value}px)`
  }
  return style
})

// ── 页头拖动（基线 + delta，边界钳制），逻辑在 useModalDrag ──
const modalEl = ref<HTMLElement | null>(null)
const { dragX, dragY, onDragStart: onHeaderDragStart, resetDrag } = useModalDrag(modalEl)

function onDragStart(event: PointerEvent): void {
  if (props.draggable) onHeaderDragStart(event)
}

const handleClose = () => {
  emit('update:modelValue', false)
  emit('close')
}

const handleOverlayClick = () => {
  if (props.maskClosable) {
    handleClose()
  }
}

// ESC key handling
const handleEscape = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && props.modelValue && props.closeOnEscape) {
    handleClose()
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleEscape)
  if (props.modelValue) {
    document.body.style.overflow = 'hidden'
  }
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleEscape)
  document.body.style.overflow = ''
  resetDrag()
})

// 关闭后重开时位置复位
watch(
  () => props.modelValue,
  (open) => {
    if (!open) {
      resetDrag()
    }
  }
)

// Watch for modelValue changes to control body scroll
const handleBodyScroll = (isOpen: boolean) => {
  document.body.style.overflow = isOpen ? 'hidden' : ''
}

// Watch modelValue
defineExpose({ handleBodyScroll })
</script>

<style scoped>
.g-modal-overlay {
  @apply fixed inset-0 z-[2000] bg-black bg-opacity-50 backdrop-blur-sm;
}

.g-modal-container {
  @apply flex items-center justify-center min-h-full p-4;
}

.g-modal {
  @apply relative max-h-[90vh] overflow-hidden flex flex-col;
}

.g-modal--fullscreen {
  max-height: 100%;
  height: 100%;
  width: 100%;
  border-radius: 0;
  box-shadow: none;
}

.g-modal-overlay--fullscreen .g-modal-container {
  height: 100%;
  padding: 0;
}

.g-modal__header {
  @apply flex items-center justify-between px-6 py-4 border-b border-gray-200;
}

.g-modal__header--draggable {
  cursor: move;
}

.g-modal__header--dragging {
  user-select: none;
}

.g-modal__title h3 {
  @apply text-lg font-semibold text-gray-900;
}

.g-modal__header-actions {
  @apply flex items-center gap-1;
}

.g-modal__close {
  @apply p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors;
}

.g-modal__body {
  @apply min-h-0 flex-1 overflow-y-auto px-6 py-4;
}

.g-modal__body--flush {
  padding: 0;
  overflow: hidden;
}

.g-modal__footer {
  @apply flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-200 bg-gray-50;
}

.g-modal--compact .g-modal__header {
  @apply px-4 py-2;
}

.g-modal--compact .g-modal__title h3 {
  @apply text-base;
}

.g-modal--compact .g-modal__close {
  @apply p-1;
}

.g-modal--compact .g-modal__body {
  @apply px-4 py-3;
}

.g-modal--compact .g-modal__footer {
  @apply gap-2 px-4 py-2;
}

.g-modal--compact-header .g-modal__header {
  @apply px-4 py-2;
}

/* Transition animations */
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.3s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-active .g-modal,
.modal-leave-active .g-modal {
  transition: all 0.3s ease;
}

.modal-enter-from .g-modal {
  transform: scale(0.9) translateY(-20px);
}

.modal-leave-to .g-modal {
  transform: scale(0.9) translateY(-20px);
}
</style>