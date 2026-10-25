<template>
  <div :class="treeClasses">
    <!-- 搜索框 -->
    <div v-if="searchable" class="g-tree__search">
      <GInput
        v-model="searchKeyword"
        placeholder="搜索节点..."
        :prefix-icon="'fas fa-search'"
        clearable
        @input="handleSearch"
      />
    </div>
    
    <!-- 树形内容 -->
    <div class="g-tree__content">
      <div v-if="isEmpty" class="g-tree__empty">
        <GEmpty description="暂无数据" />
      </div>
      
      <div v-else class="g-tree__nodes">
        <GTreeNode
          v-for="node in filteredData"
          :key="getNodeKey(node)"
          :node="node"
          :level="0"
          :expanded="isExpanded(node)"
          :selected="isSelected(node)"
          :checked="isChecked(node)"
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
          :expanded-keys="expandedKeysSet"
          :selected-keys="selectedKeysSet"
          :checked-keys="checkedKeysSet"
          @node-click="handleNodeClick"
          @node-expand="handleNodeExpand"
          @node-select="handleNodeSelect"
          @node-check="handleNodeCheck"
          @node-drag-start="handleNodeDragStart"
          @node-drag-end="handleNodeDragEnd"
          @node-drop="handleNodeDrop"
        >
          <template #title="{ node }">
            <slot name="title" :node="node">
              {{ node[titleField] }}
            </slot>
          </template>
          
          <template #icon="{ node }">
            <slot name="icon" :node="node"></slot>
          </template>
        </GTreeNode>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import GInput from '../basic/GInput.vue'
import GEmpty from './GEmpty.vue'
import GTreeNode from './GTreeNode.vue'

export interface TreeNode {
  [key: string]: any
  children?: TreeNode[]
}

interface TreeProps {
  data?: TreeNode[]
  checkable?: boolean
  selectable?: boolean
  draggable?: boolean
  searchable?: boolean
  showIcon?: boolean
  showLine?: boolean
  defaultExpandAll?: boolean
  expandedKeys?: (string | number)[]
  selectedKeys?: (string | number)[]
  checkedKeys?: (string | number)[]
  // 字段映射
  keyField?: string
  titleField?: string
  childrenField?: string
  iconField?: string
  disabledField?: string
  // 样式配置
  indent?: number
  size?: 'small' | 'medium' | 'large'
}

const props = withDefaults(defineProps<TreeProps>(), {
  data: () => [],
  checkable: false,
  selectable: true,
  draggable: false,
  searchable: false,
  showIcon: true,
  showLine: false,
  defaultExpandAll: false,
  expandedKeys: () => [],
  selectedKeys: () => [],
  checkedKeys: () => [],
  keyField: 'key',
  titleField: 'title',
  childrenField: 'children',
  iconField: 'icon',
  disabledField: 'disabled',
  indent: 24,
  size: 'medium'
})

const emit = defineEmits<{
  'update:expandedKeys': [keys: (string | number)[]]
  'update:selectedKeys': [keys: (string | number)[]]
  'update:checkedKeys': [keys: (string | number)[]]
  nodeClick: [node: TreeNode, event: MouseEvent]
  nodeExpand: [node: TreeNode, expanded: boolean]
  nodeSelect: [node: TreeNode, selected: boolean]
  nodeCheck: [node: TreeNode, checked: boolean]
  nodeDrop: [dragNode: TreeNode, dropNode: TreeNode, position: 'before' | 'after' | 'inside']
}>()

// 内部状态
const searchKeyword = ref('')
const internalExpandedKeys = ref<Set<string | number>>(new Set(props.expandedKeys))
const internalSelectedKeys = ref<Set<string | number>>(new Set(props.selectedKeys))
const internalCheckedKeys = ref<Set<string | number>>(new Set(props.checkedKeys))

// 监听外部 keys 变化
watch(() => props.expandedKeys, (newKeys) => {
  internalExpandedKeys.value = new Set(newKeys)
})

watch(() => props.selectedKeys, (newKeys) => {
  internalSelectedKeys.value = new Set(newKeys)
})

watch(() => props.checkedKeys, (newKeys) => {
  internalCheckedKeys.value = new Set(newKeys)
})

// 计算属性
const treeClasses = computed(() => {
  return [
    'g-tree',
    `g-tree--${props.size}`,
    {
      'g-tree--searchable': props.searchable,
      'g-tree--show-line': props.showLine
    }
  ]
})

const isEmpty = computed(() => {
  return !props.data || props.data.length === 0
})

const expandedKeysSet = computed(() => internalExpandedKeys.value)
const selectedKeysSet = computed(() => internalSelectedKeys.value)
const checkedKeysSet = computed(() => internalCheckedKeys.value)

// 获取节点 key
const getNodeKey = (node: TreeNode): string | number => {
  return node[props.keyField] || Math.random().toString(36).substr(2, 9)
}

// 判断节点状态
const isExpanded = (node: TreeNode): boolean => {
  if (props.defaultExpandAll) return true
  return internalExpandedKeys.value.has(getNodeKey(node))
}

const isSelected = (node: TreeNode): boolean => {
  return internalSelectedKeys.value.has(getNodeKey(node))
}

const isChecked = (node: TreeNode): boolean => {
  return internalCheckedKeys.value.has(getNodeKey(node))
}

// 过滤数据（搜索功能）
const filteredData = computed(() => {
  if (!searchKeyword.value) {
    return props.data || []
  }
  
  const filterNodes = (nodes: TreeNode[]): TreeNode[] => {
    return nodes.filter(node => {
      const title = node[props.titleField] || ''
      const hasMatch = title.toLowerCase().includes(searchKeyword.value.toLowerCase())
      
      if (hasMatch) return true
      
      // 检查子节点是否有匹配
      const children = node[props.childrenField]
      if (children && children.length > 0) {
        const filteredChildren = filterNodes(children)
        if (filteredChildren.length > 0) {
          // 创建包含过滤后子节点的新节点
          return true
        }
      }
      
      return false
    }).map(node => {
      const children = node[props.childrenField]
      if (children && children.length > 0) {
        return {
          ...node,
          [props.childrenField]: filterNodes(children)
        }
      }
      return node
    })
  }
  
  return filterNodes(props.data || [])
})

// 事件处理
const handleSearch = () => {
  // 搜索时自动展开所有节点
  if (searchKeyword.value) {
    expandAll()
  }
}

const handleNodeClick = (node: TreeNode, event: MouseEvent) => {
  emit('nodeClick', node, event)
}

const handleNodeExpand = (node: TreeNode, expanded: boolean) => {
  const key = getNodeKey(node)
  
  if (expanded) {
    internalExpandedKeys.value.add(key)
  } else {
    internalExpandedKeys.value.delete(key)
  }
  
  emit('update:expandedKeys', Array.from(internalExpandedKeys.value))
  emit('nodeExpand', node, expanded)
}

const handleNodeSelect = (node: TreeNode, selected: boolean) => {
  const key = getNodeKey(node)
  
  if (selected) {
    internalSelectedKeys.value.clear() // 单选模式
    internalSelectedKeys.value.add(key)
  } else {
    internalSelectedKeys.value.delete(key)
  }
  
  emit('update:selectedKeys', Array.from(internalSelectedKeys.value))
  emit('nodeSelect', node, selected)
}

const handleNodeCheck = (node: TreeNode, checked: boolean) => {
  const key = getNodeKey(node)
  
  if (checked) {
    internalCheckedKeys.value.add(key)
  } else {
    internalCheckedKeys.value.delete(key)
  }
  
  emit('update:checkedKeys', Array.from(internalCheckedKeys.value))
  emit('nodeCheck', node, checked)
}

const handleNodeDragStart = (_node: TreeNode, _event: DragEvent) => {
  // 拖拽开始处理
}

const handleNodeDragEnd = (_node: TreeNode, _event: DragEvent) => {
  // 拖拽结束处理
}

const handleNodeDrop = (dragNode: TreeNode, dropNode: TreeNode, position: 'before' | 'after' | 'inside') => {
  emit('nodeDrop', dragNode, dropNode, position)
}

// 公共方法
const expandAll = () => {
  const getAllKeys = (nodes: TreeNode[]): (string | number)[] => {
    const keys: (string | number)[] = []
    
    const traverse = (nodeList: TreeNode[]) => {
      nodeList.forEach(node => {
        keys.push(getNodeKey(node))
        const children = node[props.childrenField]
        if (children && children.length > 0) {
          traverse(children)
        }
      })
    }
    
    traverse(nodes)
    return keys
  }
  
  const allKeys = getAllKeys(props.data || [])
  internalExpandedKeys.value = new Set(allKeys)
  emit('update:expandedKeys', allKeys)
}

const collapseAll = () => {
  internalExpandedKeys.value.clear()
  emit('update:expandedKeys', [])
}

// 暴露方法
defineExpose({
  expandAll,
  collapseAll
})
</script>

<style scoped>
.g-tree {
  @apply bg-white rounded-lg;
}

.g-tree__search {
  @apply p-3 border-b border-gray-200;
}

.g-tree__content {
  @apply p-2;
}

.g-tree__empty {
  @apply py-8;
}

.g-tree__nodes {
  @apply space-y-1;
}

/* 尺寸变体 */
.g-tree--small {
  @apply text-sm;
}

.g-tree--large {
  @apply text-base;
}

/* 连接线样式 */
.g-tree--show-line .g-tree__nodes {
  @apply relative;
}

/* 暗色模式 */
@media (prefers-color-scheme: dark) {
  .g-tree {
    @apply bg-gray-800;
  }
  
  .g-tree__search {
    @apply border-gray-600;
  }
}
</style>