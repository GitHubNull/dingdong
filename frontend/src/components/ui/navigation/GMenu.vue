<template>
  <div :class="menuClasses">
    <template v-for="item in items" :key="getItemKey(item)">
      <!-- 分组标题 -->
      <div
        v-if="item.type === 'group'"
        class="g-menu__group"
      >
        <div class="g-menu__group-title">
          {{ item.title }}
        </div>
        <GMenu
          v-if="item.children"
          :items="item.children"
          :mode="mode"
          :theme="theme"
          :size="size"
          :inline-indent="inlineIndent + 16"
          :selected-keys="selectedKeys"
          :open-keys="openKeys"
          :multiple="multiple"
          :collapsible="false"
          @item-click="handleSubItemClick"
          @select="handleSubSelect"
          @open-change="handleSubOpenChange"
        />
      </div>
      
      <!-- 分割线 -->
      <div
        v-else-if="item.type === 'divider'"
        class="g-menu__divider"
      ></div>
      
      <!-- 子菜单 -->
      <div
        v-else-if="item.children && item.children.length > 0"
        :class="getSubmenuClasses(item)"
      >
        <!-- 子菜单标题 -->
        <div
          :class="getSubmenuTitleClasses(item)"
          :style="getItemStyle(item)"
          @click="handleSubmenuClick(item)"
        >
          <!-- 图标 -->
          <span v-if="item.icon" class="g-menu__item-icon">
            <component :is="resolveFasIcon(item.icon)" size="16" />
          </span>
          
          <!-- 标题 -->
          <span class="g-menu__item-title">
            {{ item.title }}
          </span>
          
          <!-- 展开图标 -->
          <span
            v-if="mode === 'inline'"
            class="g-menu__submenu-arrow"
            :class="{ 'g-menu__submenu-arrow--open': isOpen(item) }"
          >
            <RiArrowRightLine size="12" :class="{ 'g-menu__submenu-arrow-icon--open': isOpen(item) }" />
          </span>
        </div>
        
        <!-- 子菜单内容 -->
        <Transition name="g-submenu">
          <div
            v-if="mode === 'inline' && isOpen(item)"
            class="g-menu__submenu-content"
          >
            <GMenu
              :items="item.children"
              :mode="mode"
              :theme="theme"
              :size="size"
              :inline-indent="inlineIndent + 16"
              :selected-keys="selectedKeys"
              :open-keys="openKeys"
              :multiple="multiple"
              :collapsible="false"
              @item-click="handleSubItemClick"
              @select="handleSubSelect"
              @open-change="handleSubOpenChange"
            />
          </div>
        </Transition>
        
        <!-- 弹出菜单（水平/垂直模式） -->
        <Teleport v-if="mode !== 'inline'" to="body">
          <Transition name="g-submenu-popup">
            <div
              v-if="isOpen(item)"
              class="g-menu__submenu-popup"
              :style="popupStyle"
            >
              <GMenu
                :items="item.children"
                mode="vertical"
                :theme="theme"
                :size="size"
                :selected-keys="selectedKeys"
                :open-keys="openKeys"
                :multiple="multiple"
                :collapsible="false"
                @item-click="handleSubItemClick"
                @select="handleSubSelect"
                @open-change="handleSubOpenChange"
              />
            </div>
          </Transition>
        </Teleport>
      </div>
      
      <!-- 普通菜单项 -->
      <div
        v-else
        :class="getItemClasses(item)"
        :style="getItemStyle(item)"
        @click="handleItemClick(item)"
      >
        <!-- 图标 -->
        <span v-if="item.icon" class="g-menu__item-icon">
          <component :is="resolveFasIcon(item.icon)" size="16" />
        </span>
        
        <!-- 标题 -->
        <span class="g-menu__item-title">
          {{ item.title }}
        </span>
        
        <!-- 徽章 -->
        <span v-if="item.badge" class="g-menu__item-badge">
          <GBadge :count="item.badge" />
        </span>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RiArrowRightLine } from '@remixicon/vue'
import GBadge from '../display/GBadge.vue'
import { resolveFasIcon } from '../../../utils/fasIconMap'

export interface MenuItem {
  key: string | number
  title: string
  icon?: string
  disabled?: boolean
  badge?: number | string
  type?: 'item' | 'group' | 'divider' | 'submenu'
  children?: MenuItem[]
  path?: string
  target?: '_blank' | '_self'
  danger?: boolean
  [key: string]: any
}

interface MenuProps {
  items?: MenuItem[]
  mode?: 'horizontal' | 'vertical' | 'inline'
  theme?: 'light' | 'dark'
  size?: 'small' | 'medium' | 'large'
  selectedKeys?: (string | number)[]
  openKeys?: (string | number)[]
  multiple?: boolean
  collapsible?: boolean
  inlineIndent?: number
}

const props = withDefaults(defineProps<MenuProps>(), {
  items: () => [],
  mode: 'vertical',
  theme: 'light',
  size: 'medium',
  selectedKeys: () => [],
  openKeys: () => [],
  multiple: false,
  collapsible: true,
  inlineIndent: 16
})

const emit = defineEmits<{
  itemClick: [item: MenuItem]
  select: [keys: (string | number)[], item: MenuItem]
  openChange: [keys: (string | number)[]]
}>()

// 递归子菜单的事件转发处理器
const handleSubItemClick = (item: MenuItem) => emit('itemClick', item)
const handleSubSelect = (keys: (string | number)[], item: MenuItem) => emit('select', keys, item)
const handleSubOpenChange = (keys: (string | number)[]) => emit('openChange', keys)

// 弹出菜单位置
const popupStyle = ref({})

const menuClasses = computed(() => {
  return [
    'g-menu',
    `g-menu--${props.mode}`,
    `g-menu--${props.theme}`,
    `g-menu--${props.size}`,
    {
      'g-menu--collapsible': props.collapsible
    }
  ]
})

// 获取项目 key
const getItemKey = (item: MenuItem): string | number => {
  return item.key || item.title
}

// 判断菜单是否展开
const isOpen = (item: MenuItem): boolean => {
  return props.openKeys.includes(getItemKey(item))
}

// 判断菜单是否选中
const isSelected = (item: MenuItem): boolean => {
  return props.selectedKeys.includes(getItemKey(item))
}

// 获取菜单项样式类
const getItemClasses = (item: MenuItem) => {
  return [
    'g-menu__item',
    {
      'g-menu__item--selected': isSelected(item),
      'g-menu__item--disabled': item.disabled,
      'g-menu__item--danger': item.danger
    }
  ]
}

// 获取子菜单样式类
const getSubmenuClasses = (item: MenuItem) => {
  return [
    'g-menu__submenu',
    {
      'g-menu__submenu--open': isOpen(item),
      'g-menu__submenu--disabled': item.disabled
    }
  ]
}

// 获取子菜单标题样式类
const getSubmenuTitleClasses = (item: MenuItem) => {
  return [
    'g-menu__submenu-title',
    {
      'g-menu__submenu-title--disabled': item.disabled
    }
  ]
}

// 获取项目样式
const getItemStyle = (_item: MenuItem) => {
  if (props.mode === 'inline') {
    return {
      paddingLeft: `${props.inlineIndent}px`
    }
  }
  return {}
}

// 处理菜单项点击
const handleItemClick = (item: MenuItem) => {
  if (item.disabled) return
  
  emit('itemClick', item)
  
  const key = getItemKey(item)
  let newSelectedKeys = [...props.selectedKeys]
  
  if (props.multiple) {
    const index = newSelectedKeys.indexOf(key)
    if (index > -1) {
      newSelectedKeys.splice(index, 1)
    } else {
      newSelectedKeys.push(key)
    }
  } else {
    newSelectedKeys = [key]
  }
  
  emit('select', newSelectedKeys, item)
}

// 处理子菜单点击
const handleSubmenuClick = (item: MenuItem) => {
  if (item.disabled) return
  
  const key = getItemKey(item)
  let newOpenKeys = [...props.openKeys]
  
  const index = newOpenKeys.indexOf(key)
  if (index > -1) {
    newOpenKeys.splice(index, 1)
  } else {
    newOpenKeys.push(key)
  }
  
  emit('openChange', newOpenKeys)
}
</script>

<style scoped>
.g-menu {
  @apply bg-white border-r border-gray-200;
}

.g-menu--dark {
  @apply bg-gray-800 border-gray-700;
}

/* 模式样式 */
.g-menu--horizontal {
  @apply flex border-r-0 border-b border-gray-200;
}

.g-menu--horizontal.g-menu--dark {
  @apply border-gray-700;
}

.g-menu--vertical,
.g-menu--inline {
  @apply flex-col;
}

/* 尺寸 */
.g-menu--small {
  @apply text-sm;
}

.g-menu--large {
  @apply text-base;
}

/* 分组 */
.g-menu__group {
  @apply mb-2;
}

.g-menu__group-title {
  @apply px-4 py-2 text-xs font-medium text-gray-500 uppercase tracking-wider;
}

.g-menu--dark .g-menu__group-title {
  @apply text-gray-400;
}

/* 分割线 */
.g-menu__divider {
  @apply my-2 border-t border-gray-200;
}

.g-menu--dark .g-menu__divider {
  @apply border-gray-700;
}

/* 菜单项 */
.g-menu__item,
.g-menu__submenu-title {
  @apply flex items-center px-4 py-2 cursor-pointer transition-colors;
  @apply hover:bg-gray-100;
}

.g-menu--dark .g-menu__item,
.g-menu--dark .g-menu__submenu-title {
  @apply hover:bg-gray-700;
}

.g-menu--horizontal .g-menu__item,
.g-menu--horizontal .g-menu__submenu-title {
  @apply px-6;
}

/* 尺寸变体 */
.g-menu--small .g-menu__item,
.g-menu--small .g-menu__submenu-title {
  @apply px-3 py-1;
}

.g-menu--large .g-menu__item,
.g-menu--large .g-menu__submenu-title {
  @apply px-6 py-3;
}

/* 选中状态 */
.g-menu__item--selected {
  @apply bg-blue-50 text-blue-600 border-r-2 border-blue-600;
}

.g-menu--dark .g-menu__item--selected {
  @apply bg-blue-900 bg-opacity-30 text-blue-400 border-blue-500;
}

.g-menu--horizontal .g-menu__item--selected {
  @apply border-r-0 border-b-2;
}

/* 禁用状态 */
.g-menu__item--disabled,
.g-menu__submenu-title--disabled {
  @apply opacity-50 cursor-not-allowed;
  @apply hover:bg-transparent;
}

.g-menu--dark .g-menu__item--disabled,
.g-menu--dark .g-menu__submenu-title--disabled {
  @apply hover:bg-transparent;
}

/* 危险状态 */
.g-menu__item--danger {
  @apply text-red-600;
}

.g-menu--dark .g-menu__item--danger {
  @apply text-red-400;
}

/* 图标 */
.g-menu__item-icon {
  @apply mr-2 flex-shrink-0;
}

/* 标题 */
.g-menu__item-title {
  @apply flex-1 truncate;
}

/* 徽章 */
.g-menu__item-badge {
  @apply ml-2;
}

/* 子菜单 */
.g-menu__submenu {
  @apply relative;
}

.g-menu__submenu-arrow {
  @apply ml-auto transition-transform duration-200;
}

.g-menu__submenu-arrow--open {
  @apply rotate-180;
}

.g-menu__submenu-arrow-icon--open {
  transform: rotate(90deg);
}

.g-menu__submenu-content {
  @apply bg-gray-50;
}

.g-menu--dark .g-menu__submenu-content {
  @apply bg-gray-900;
}

/* 弹出菜单 */
.g-menu__submenu-popup {
  @apply absolute z-50 min-w-48 bg-white rounded-lg shadow-lg border border-gray-200;
}

.g-menu--dark .g-menu__submenu-popup {
  @apply bg-gray-800 border-gray-700;
}

/* 动画 */
.g-submenu-enter-active,
.g-submenu-leave-active {
  @apply transition-all duration-200;
}

.g-submenu-enter-from,
.g-submenu-leave-to {
  @apply opacity-0 max-h-0;
}

.g-submenu-enter-to,
.g-submenu-leave-from {
  @apply opacity-100 max-h-96;
}

.g-submenu-popup-enter-active,
.g-submenu-popup-leave-active {
  @apply transition-all duration-200;
}

.g-submenu-popup-enter-from,
.g-submenu-popup-leave-to {
  @apply opacity-0 scale-95;
}

/* 响应式 */
@media (max-width: 768px) {
  .g-menu--horizontal {
    @apply flex-col border-b-0 border-r border-gray-200;
  }
}
</style>