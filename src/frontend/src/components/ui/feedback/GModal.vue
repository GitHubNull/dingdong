<template>
  <Teleport to="body">
    <Transition name="modal" appear>
      <div
        v-if="modelValue"
        class="g-modal-overlay"
        :class="{ 'g-modal-overlay--fullscreen': effectiveSize === 'fullscreen' }"
        :style="{ zIndex: zIndex ?? '' }"
        @click="handleOverlayClick"
      >
        <div class="g-modal-container">
          <div ref="modalEl" :class="modalClasses" :style="modalStyle" @click.stop>
            <!-- Header -->
            <div
              v-if="$slots.header || title || closable"
              class="g-modal__header"
              :class="{ 'g-modal__header--draggable': draggable && !isMaximized }"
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
                  v-if="maximizable"
                  class="g-modal__close g-modal__maximize"
                  :title="isMaximized ? t('ui.modal.restore') : t('ui.modal.maximize')"
                  :aria-label="isMaximized ? t('ui.modal.restore') : t('ui.modal.maximize')"
                  @click="toggleMaximize"
                >
                  <DdFullscreenExit v-if="isMaximized" size="16" />
                  <DdFullscreen v-else size="16" />
                </button>
                <button
                  v-if="closable"
                  class="g-modal__close"
                  :title="t('ui.modal.close')"
                  :aria-label="t('ui.modal.close')"
                  @click="handleClose"
                >
                  <DdClose size="16" />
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

            <!-- Resize handle -->
            <div
              v-if="resizable && !isMaximized"
              class="g-modal__resize-handle"
              @pointerdown="onResizeStart"
            ></div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { DdClose, DdFullscreen, DdFullscreenExit } from '@/components/ui/icon/ddCompatIcons'
import { useModalDrag } from './composables/useModalDrag'
import { useModalResize } from './composables/useModalResize'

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
  /** 右下角拖拽调整尺寸（钳制最小尺寸与视口） */
  resizable?: boolean
  /** 页头提供最大化/还原按钮；最大化时禁用拖动与 resize */
  maximizable?: boolean
  /** 遮罩层 z-index；缺省沿用 z-[2000]，嵌套在其它弹窗之上时显式提高 */
  zIndex?: number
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
  draggable: false,
  resizable: false,
  maximizable: false,
  zIndex: undefined
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  close: []
  open: []
}>()

const isMaximized = ref(false)
const effectiveSize = computed(() => (isMaximized.value ? 'fullscreen' : props.size))

const modalClasses = computed(() => {
  const baseClasses = [
    'g-modal',
    'bg-white rounded-lg shadow-2xl transform transition-all',
    ...(props.compact ? ['g-modal--compact'] : []),
    ...(props.compactHeader ? ['g-modal--compact-header'] : []),
    ...(isResizing.value ? ['g-modal--resizing'] : [])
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
  if (isMaximized.value) {
    classes.push(sizeClasses.fullscreen, 'g-modal--fullscreen')
  } else if (!props.width && !props.height && resizeWidth.value === null) {
    // 手动 resize 后改走内联宽高；size 类（含 max-w-*）必须丢弃，否则会钳住放大
    classes.push(sizeClasses[props.size])
    if (props.size === 'fullscreen') {
      classes.push('g-modal--fullscreen')
    }
  }
  return classes.join(' ')
})

// 运行时动态宽高必须用内联样式；动态拼接的 Tailwind 任意值类不会被编译
const modalStyle = computed(() => {
  // 最大化时显式 transform:none：防止被拖动偏移推出视口；也比「清空后重设同值」
  // 更稳（happy-dom 对同值回设有去重缺陷，真实浏览器无此问题）
  if (isMaximized.value) return { transform: 'none' }
  const style: Record<string, string> = {}
  if (resizeWidth.value !== null && resizeHeight.value !== null) {
    style.width = `${resizeWidth.value}px`
    style.height = `${resizeHeight.value}px`
    style.maxWidth = '95vw'
  } else {
    if (props.width) {
      style.width = typeof props.width === 'number' ? `${props.width}px` : props.width
      style.maxWidth = '95vw'
    }
    if (props.height) style.height = typeof props.height === 'number' ? `${props.height}px` : props.height
  }
  // (0,0) 时不写 transform，保留进场动画
  if (dragX.value !== 0 || dragY.value !== 0) {
    style.transform = `translate(${dragX.value}px, ${dragY.value}px)`
  }
  return style
})

// ── 页头拖动（基线 + delta，边界钳制），逻辑在 useModalDrag ──
const modalEl = ref<HTMLElement | null>(null)
const { dragX, dragY, onDragStart: onHeaderDragStart, resetDrag } = useModalDrag(modalEl)
// ── 右下角 resize，逻辑在 useModalResize ──
const { resizeWidth, resizeHeight, isResizing, onResizeStart, resetResize } = useModalResize(modalEl)

function onDragStart(event: PointerEvent): void {
  if (props.draggable && !isMaximized.value) onHeaderDragStart(event)
}

function toggleMaximize(): void {
  isMaximized.value = !isMaximized.value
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
  if (event.defaultPrevented) return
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

// 关闭后重开时位置与几何复位
watch(
  () => props.modelValue,
  (open) => {
    if (!open) {
      resetDrag()
      resetResize()
      isMaximized.value = false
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

/* resize 期间关掉根类 transition-all，避免橡皮筋滞后与抖动 */
.g-modal--resizing {
  transition: none;
}

.g-modal__resize-handle {
  @apply absolute bottom-0 right-0 h-3.5 w-3.5;
  cursor: nwse-resize;
  touch-action: none;
  background: linear-gradient(135deg, transparent 50%, rgb(var(--c-gray-300)) 50%);
  border-bottom-right-radius: 0.5rem;
}

.g-modal__resize-handle:hover {
  background: linear-gradient(135deg, transparent 50%, rgb(var(--c-gray-400)) 50%);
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