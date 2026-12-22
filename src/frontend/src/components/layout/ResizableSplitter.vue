<template>
  <div 
    class="resizable-splitter"
    :class="[
      `splitter-${direction}`,
      { 'is-resizing': isResizing }
    ]"
    @mousedown="startResize"
    @touchstart="startResize"
  >
    <div class="splitter-handle">
      <div class="splitter-line"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

interface Props {
  direction: 'horizontal' | 'vertical'
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false
})

const emit = defineEmits<{
  resize: [delta: number]
  'resize-start': []
  'resize-end': []
}>()

const isResizing = ref(false)

const startResize = (event: MouseEvent | TouchEvent) => {
  if (props.disabled || isResizing.value) return

  event.preventDefault()
  isResizing.value = true
  emit('resize-start')

  const startX = 'touches' in event ? event.touches[0].clientX : event.clientX
  const startY = 'touches' in event ? event.touches[0].clientY : event.clientY

  const handleMove = (moveEvent: MouseEvent | TouchEvent) => {
    if ('touches' in moveEvent && moveEvent.cancelable) moveEvent.preventDefault()
    const currentX = 'touches' in moveEvent ? moveEvent.touches[0].clientX : moveEvent.clientX
    const currentY = 'touches' in moveEvent ? moveEvent.touches[0].clientY : moveEvent.clientY

    const deltaX = currentX - startX
    const deltaY = currentY - startY

    const delta = props.direction === 'horizontal' ? deltaX : deltaY
    emit('resize', delta)
  }

  const handleEnd = () => {
    isResizing.value = false
    document.removeEventListener('mousemove', handleMove)
    document.removeEventListener('mouseup', handleEnd)
    document.removeEventListener('touchmove', handleMove)
    document.removeEventListener('touchend', handleEnd)
    document.removeEventListener('touchcancel', handleEnd)
    window.removeEventListener('blur', handleEnd)
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
    emit('resize-end')
  }

  document.addEventListener('mousemove', handleMove)
  document.addEventListener('mouseup', handleEnd)
  document.addEventListener('touchmove', handleMove, { passive: false })
  document.addEventListener('touchend', handleEnd)
  document.addEventListener('touchcancel', handleEnd)
  window.addEventListener('blur', handleEnd)
  
  document.body.style.cursor = props.direction === 'horizontal' ? 'col-resize' : 'row-resize'
  document.body.style.userSelect = 'none'
}
</script>

<style scoped>
.resizable-splitter {
  position: relative;
  background: transparent;
  z-index: 100;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.splitter-horizontal {
  width: 8px;
  height: 100%;
  cursor: col-resize;
}

.splitter-vertical {
  height: 8px;
  width: 100%;
  cursor: row-resize;
}

.splitter-handle {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.2s ease;
}

.splitter-horizontal .splitter-handle {
  width: 8px;
  height: 100%;
}

.splitter-vertical .splitter-handle {
  height: 8px;
  width: 100%;
}

.splitter-line {
  background: rgb(var(--c-gray-200));
  transition: all 0.2s ease;
}

.splitter-horizontal .splitter-line {
  width: 1px;
  height: 60px;
}

.splitter-vertical .splitter-line {
  height: 1px;
  width: 60px;
}

.resizable-splitter:hover .splitter-line,
.is-resizing .splitter-line {
  background: rgb(var(--c-blue-500));
}

.splitter-horizontal:hover .splitter-line,
.splitter-horizontal.is-resizing .splitter-line {
  width: 2px;
  height: 100px;
}

.splitter-vertical:hover .splitter-line,
.splitter-vertical.is-resizing .splitter-line {
  height: 2px;
  width: 100px;
}

/* 增加拖拽区域 */
.splitter-horizontal::before {
  content: '';
  position: absolute;
  top: 0;
  left: -4px;
  right: -4px;
  bottom: 0;
  cursor: col-resize;
}

.splitter-vertical::before {
  content: '';
  position: absolute;
  top: -4px;
  left: 0;
  right: 0;
  bottom: -4px;
  cursor: row-resize;
}
</style>