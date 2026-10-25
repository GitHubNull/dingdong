<!--
  右键上下文菜单组件
  通用的右键菜单组件
-->
<template>
  <teleport to="body">
    <div 
      v-if="show"
      class="context-menu-overlay"
      @click="$emit('close')"
      @contextmenu.prevent
    >
      <div 
        class="context-menu"
        :style="{ left: x + 'px', top: y + 'px' }"
        @click.stop
      >
        <template v-for="item in items" :key="item.id ?? item.label">
          <hr v-if="item.separator" class="menu-separator" />
          <div
            v-else
            class="menu-item"
            :class="{
              danger: item.danger,
              disabled: item.disabled
            }"
            @click="handleItemClick(item)"
          >
            <RiFileTextLine size="14" class="menu-icon" />
            <span class="menu-label">{{ item.label }}</span>
            <span v-if="item.shortcut" class="menu-shortcut">{{ item.shortcut }}</span>
          </div>
        </template>
      </div>
    </div>
  </teleport>
</template>

<script setup lang="ts">
import { RiFileTextLine } from '@remixicon/vue'

interface MenuItem {
  id?: string
  label?: string
  icon?: string
  shortcut?: string
  danger?: boolean
  disabled?: boolean
  separator?: boolean
}

interface Props {
  show?: boolean
  x: number
  y: number
  items: MenuItem[]
}

interface Emits {
  (e: 'select', itemId: string): void
  (e: 'close'): void
}

defineProps<Props>()
const emit = defineEmits<Emits>()

const handleItemClick = (item: MenuItem) => {
  if (item.disabled || item.separator) return
  if (item.id) {
    emit('select', item.id)
  }
}
</script>

<style scoped>
.context-menu-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1000;
  background: transparent;
}

.context-menu {
  position: fixed;
  background: white;
  border: 1px solid #e5e7eb;
  border-radius: 0.5rem;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15);
  padding: 0.5rem 0;
  min-width: 160px;
  font-size: 0.875rem;
  z-index: 1001;
}

.menu-item {
  display: flex;
  align-items: center;
  padding: 0.5rem 1rem;
  cursor: pointer;
  transition: background-color 0.15s ease;
  color: #374151;
}

.menu-item:hover:not(.disabled) {
  background: #f3f4f6;
}

.menu-item.danger {
  color: #dc2626;
}

.menu-item.danger:hover:not(.disabled) {
  background: #fef2f2;
}

.menu-item.disabled {
  color: #9ca3af;
  cursor: not-allowed;
}

.menu-icon {
  width: 1rem;
  margin-right: 0.75rem;
  font-size: 0.875rem;
  text-align: center;
}

.menu-label {
  flex: 1;
}

.menu-shortcut {
  font-size: 0.75rem;
  color: #6b7280;
  margin-left: 1rem;
}

.menu-separator {
  border: none;
  border-top: 1px solid #e5e7eb;
  margin: 0.25rem 0;
}
</style>