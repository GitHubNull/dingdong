<!--
  通用行右键菜单：fixed 定位（Teleport 到 body 防表格 overflow 裁剪），视口边缘自动翻转，
  全局点击外部 / Esc / 窗口缩放关闭。配合 useRowContextMenu 使用。
-->
<template>
  <Teleport to="body">
    <div v-if="open && items.length" ref="menuRef" class="row-context-menu" :style="{ left: pos.x + 'px', top: pos.y + 'px' }">
      <button
        v-for="(item, i) in items"
        :key="i"
        type="button"
        class="row-menu-item"
        :disabled="item.disabled"
        @click="onItemClick(item)"
      >
        {{ item.label }}
      </button>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { RowMenuItem } from './useRowContextMenu'

const props = defineProps<{
  open: boolean
  items: RowMenuItem[]
  x: number
  y: number
}>()

const emit = defineEmits<{
  close: []
}>()

const menuRef = ref<HTMLElement | null>(null)
const measured = ref<{ w: number; h: number } | null>(null)

// 视口钳制：右/下边缘溢出时翻转到光标左/上方
const pos = computed(() => {
  const { w, h } = measured.value ?? { w: 0, h: 0 }
  const gap = 4
  return {
    x: props.x + w + gap > window.innerWidth ? Math.max(gap, props.x - w - gap) : props.x,
    y: props.y + h + gap > window.innerHeight ? Math.max(gap, props.y - h - gap) : props.y,
  }
})

onMounted(() => {
  const el = menuRef.value
  if (el) measured.value = { w: el.offsetWidth, h: el.offsetHeight }
  document.addEventListener('mousedown', onDocDown, true)
  document.addEventListener('keydown', onKeyDown)
  window.addEventListener('resize', onClose)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocDown, true)
  document.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('resize', onClose)
})

// items 变化（重新 show）后重新量尺寸
watch(() => props.items, () => {
  measured.value = null
  requestAnimationFrame(() => {
    const el = menuRef.value
    if (el) measured.value = { w: el.offsetWidth, h: el.offsetHeight }
  })
})

function onDocDown(event: MouseEvent): void {
  if (menuRef.value && !menuRef.value.contains(event.target as Node)) onClose()
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape') onClose()
}

function onClose(): void {
  emit('close')
}

function onItemClick(item: RowMenuItem): void {
  if (item.disabled) return
  item.onClick()
  onClose()
}
</script>

<style scoped>
.row-context-menu {
  @apply fixed z-[9999] min-w-[140px] py-1 bg-white border border-gray-200 rounded-lg shadow-lg flex flex-col;
}

.row-menu-item {
  @apply px-3 py-1.5 text-left text-xs text-gray-700 bg-transparent border-none cursor-pointer
         hover:bg-blue-50 hover:text-blue-700 transition-colors;
}

.row-menu-item:disabled {
  @apply text-gray-300 cursor-not-allowed hover:bg-transparent hover:text-gray-300;
}
</style>
