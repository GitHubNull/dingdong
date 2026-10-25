<template>
  <div class="g-tree-node">
    <!-- 节点内容 -->
    <div
      :class="nodeClasses"
      :style="nodeStyle"
      @click="handleClick"
      @dragstart="handleDragStart"
      @dragend="handleDragEnd"
      @dragover="handleDragOver"
      @drop="handleDrop"
    >
      <!-- 展开/收起图标 -->
      <span
        v-if="hasChildren"
        class="g-tree-node__expand"
        @click.stop="toggleExpand"
      >
        <RiArrowRightLine size="14" :class="{ 'g-tree-node__expand-icon--open': isExpanded }" />
      </span>
      <span v-else class="g-tree-node__expand g-tree-node__expand--placeholder"></span>
      
      <!-- 复选框 -->
      <GCheckbox
        v-if="checkable"
        :model-value="checked"
        class="g-tree-node__checkbox"
        @update:model-value="handleCheck"
        @click.stop
      />
      
      <!-- 节点图标 -->
      <span v-if="showIcon" class="g-tree-node__icon">
        <slot name="icon" :node="node">
          <component :is="resolvedNodeIcon" v-if="resolvedNodeIcon" size="14" />
        </slot>
      </span>
      
      <!-- 节点标题 -->
      <span class="g-tree-node__title">
        <slot name="title" :node="node">
          {{ node[titleField] }}
        </slot>
      </span>
      
      <!-- 节点操作 -->
      <span v-if="$slots.actions" class="g-tree-node__actions">
        <slot name="actions" :node="node"></slot>
      </span>
    </div>
    
    <!-- 子节点 -->
    <Transition name="g-tree-node-children">
      <div v-if="hasChildren && isExpanded" class="g-tree-node__children">
        <GTreeNode
          v-for="child in children"
          :key="getChildKey(child)"
          :node="child"
          :level="level + 1"
          :expanded="isChildExpanded(child)"
          :selected="isChildSelected(child)"
          :checked="isChildChecked(child)"
          :checkable="checkable"
          :selectable="selectable"
          :draggable="draggable"
          :icon-field="iconField"
          :title-field="titleField"
          :children-field="childrenField"
          :key-field="keyField"
          :disabled-field="disabledField"
          :indent="indent"
          :show-icon="showIcon"
          :show-line="showLine"
          :default-expand-all="defaultExpandAll"
          :expanded-keys="expandedKeys"
          :selected-keys="selectedKeys"
          :checked-keys="checkedKeys"
          @node-click="(node, event) => emit('nodeClick', node, event)"
          @node-expand="(node, expanded) => emit('nodeExpand', node, expanded)"
          @node-select="(node, selected) => emit('nodeSelect', node, selected)"
          @node-check="(node, checked) => emit('nodeCheck', node, checked)"
          @node-drag-start="(node, event) => emit('nodeDragStart', node, event)"
          @node-drag-end="(node, event) => emit('nodeDragEnd', node, event)"
          @node-drop="(dragNode, dropNode, position) => emit('nodeDrop', dragNode, dropNode, position)"
        >
          <template #title="scope">
            <slot name="title" :node="getSlotNode(scope)"></slot>
          </template>

          <template #icon="scope">
            <slot name="icon" :node="getSlotNode(scope)"></slot>
          </template>

          <template #actions="scope">
            <slot name="actions" :node="getSlotNode(scope)"></slot>
          </template>
        </GTreeNode>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { TreeNode } from './GTree.vue'
import GCheckbox from '../basic/GCheckbox.vue'
import { RiArrowRightLine, RiFileLine, RiFolderLine, RiFolderOpenLine } from '@remixicon/vue'
import { resolveFasIcon } from '../../../utils/fasIconMap'
import type { Component } from 'vue'

interface TreeNodeProps {
  node: TreeNode
  level: number
  expanded?: boolean
  selected?: boolean
  checked?: boolean
  checkable?: boolean
  selectable?: boolean
  draggable?: boolean
  iconField: string
  titleField: string
  childrenField: string
  keyField: string
  disabledField: string
  indent: number
  showIcon: boolean
  showLine: boolean
  defaultExpandAll: boolean
  expandedKeys: Set<string | number>
  selectedKeys: Set<string | number>
  checkedKeys: Set<string | number>
}

const props = defineProps<TreeNodeProps>()

// 显式插槽类型声明，避免递归组件作用域插槽类型循环推断产生隐式 any
defineSlots<{
  title?: (props: { node: TreeNode }) => unknown
  icon?: (props: { node: TreeNode }) => unknown
  actions?: (props: { node: TreeNode }) => unknown
}>()

const emit = defineEmits<{
  nodeClick: [node: TreeNode, event: MouseEvent]
  nodeExpand: [node: TreeNode, expanded: boolean]
  nodeSelect: [node: TreeNode, selected: boolean]
  nodeCheck: [node: TreeNode, checked: boolean]
  nodeDragStart: [node: TreeNode, event: DragEvent]
  nodeDragEnd: [node: TreeNode, event: DragEvent]
  nodeDrop: [dragNode: TreeNode, dropNode: TreeNode, position: 'before' | 'after' | 'inside']
}>()

// 计算属性
const children = computed(() => {
  return props.node[props.childrenField] || []
})

const hasChildren = computed(() => {
  return children.value.length > 0
})

const isExpanded = computed(() => {
  if (props.defaultExpandAll) return true
  return props.expanded || false
})

const isDisabled = computed(() => {
  return props.node[props.disabledField] || false
})

// 节点默认图标：有子节点用文件夹（随展开状态切换），否则用文件图标
const defaultIconComponent = computed<Component>(() => {
  if (hasChildren.value) {
    return isExpanded.value ? RiFolderOpenLine : RiFolderLine
  }
  return RiFileLine
})

// 优先使用节点数据中的图标字段（支持 'fas fa-xxx' / 短名），否则用默认图标
const resolvedNodeIcon = computed<Component | null>(() => {
  return resolveFasIcon(props.node[props.iconField]) ?? defaultIconComponent.value
})

const nodeClasses = computed(() => {
  return [
    'g-tree-node__content',
    {
      'g-tree-node__content--selected': props.selected,
      'g-tree-node__content--disabled': isDisabled.value,
      'g-tree-node__content--draggable': props.draggable,
      'g-tree-node__content--selectable': props.selectable
    }
  ]
})

const nodeStyle = computed(() => {
  return {
    paddingLeft: `${props.level * props.indent}px`
  }
})

// 子组件插槽作用域类型标注（避免递归组件插槽解构产生隐式 any）
const getSlotNode = (scope: { node: TreeNode }): TreeNode => scope.node

// 获取子节点 key
const getChildKey = (child: TreeNode): string | number => {
  return child[props.keyField] || Math.random().toString(36).substr(2, 9)
}

// 判断子节点状态
const isChildExpanded = (child: TreeNode): boolean => {
  if (props.defaultExpandAll) return true
  const key = getChildKey(child)
  return props.expandedKeys.has(key)
}

const isChildSelected = (child: TreeNode): boolean => {
  const key = getChildKey(child)
  return props.selectedKeys.has(key)
}

const isChildChecked = (child: TreeNode): boolean => {
  const key = getChildKey(child)
  return props.checkedKeys.has(key)
}

// 事件处理
const handleClick = (event: MouseEvent) => {
  if (isDisabled.value) return
  
  if (props.selectable) {
    emit('nodeSelect', props.node, !props.selected)
  }
  
  emit('nodeClick', props.node, event)
}

const toggleExpand = () => {
  if (hasChildren.value) {
    emit('nodeExpand', props.node, !isExpanded.value)
  }
}

const handleCheck = (checked: boolean) => {
  emit('nodeCheck', props.node, checked)
}

// 拖拽事件
const handleDragStart = (event: DragEvent) => {
  if (!props.draggable || isDisabled.value) {
    event.preventDefault()
    return
  }
  
  event.dataTransfer!.effectAllowed = 'move'
  event.dataTransfer!.setData('text/plain', JSON.stringify(props.node))
  emit('nodeDragStart', props.node, event)
}

const handleDragEnd = (event: DragEvent) => {
  emit('nodeDragEnd', props.node, event)
}

const handleDragOver = (event: DragEvent) => {
  if (!props.draggable) return
  
  event.preventDefault()
  event.dataTransfer!.dropEffect = 'move'
}

const handleDrop = (event: DragEvent) => {
  if (!props.draggable) return
  
  event.preventDefault()
  
  const dragData = event.dataTransfer!.getData('text/plain')
  if (dragData) {
    try {
      const dragNode = JSON.parse(dragData)
      // 简单实现，实际应该根据鼠标位置判断插入位置
      emit('nodeDrop', dragNode, props.node, 'inside')
    } catch (error) {
      console.error('Drop error:', error)
    }
  }
}
</script>

<style scoped>
.g-tree-node__content {
  @apply flex items-center px-2 py-1 rounded cursor-pointer transition-colors;
  @apply hover:bg-gray-100;
}

.g-tree-node__content--selected {
  @apply bg-blue-50 text-blue-600;
}

.g-tree-node__content--disabled {
  @apply opacity-50 cursor-not-allowed;
}

.g-tree-node__content--draggable {
  @apply cursor-move;
}

.g-tree-node__content:not(.g-tree-node__content--selectable) {
  @apply cursor-default;
}

/* 展开图标 */
.g-tree-node__expand {
  @apply w-4 h-4 flex items-center justify-center text-gray-500 hover:text-gray-700 cursor-pointer;
  @apply mr-1;
}

.g-tree-node__expand--placeholder {
  @apply cursor-default;
}

.g-tree-node__expand-icon--open {
  transform: rotate(90deg);
}

/* 复选框 */
.g-tree-node__checkbox {
  @apply mr-2;
}

/* 图标 */
.g-tree-node__icon {
  @apply mr-2 text-gray-500;
}

/* 标题 */
.g-tree-node__title {
  @apply flex-1 truncate text-sm;
}

/* 操作按钮 */
.g-tree-node__actions {
  @apply ml-2 opacity-0 transition-opacity;
}

.g-tree-node__content:hover .g-tree-node__actions {
  @apply opacity-100;
}

/* 子节点 */
.g-tree-node__children {
  @apply ml-2;
}

/* 子节点动画 */
.g-tree-node-children-enter-active,
.g-tree-node-children-leave-active {
  @apply transition-all duration-200;
}

.g-tree-node-children-enter-from {
  @apply opacity-0 -translate-y-2;
}

.g-tree-node-children-leave-to {
  @apply opacity-0 -translate-y-2;
}

/* 暗色模式 */
@media (prefers-color-scheme: dark) {
  .g-tree-node__content {
    @apply hover:bg-gray-700;
  }
  
  .g-tree-node__content--selected {
    @apply bg-blue-900 bg-opacity-30 text-blue-400;
  }
  
  .g-tree-node__expand,
  .g-tree-node__icon {
    @apply text-gray-400 hover:text-gray-300;
  }
  
  .g-tree-node__title {
    @apply text-gray-300;
  }
}
</style>