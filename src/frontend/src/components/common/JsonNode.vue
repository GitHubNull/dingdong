<template>
  <div class="json-node" :style="{ marginLeft: level * 20 + 'px' }">
    <div v-if="isObject(data) || isArray(data)" class="json-branch">
      <span 
        class="json-toggle" 
        @click="toggleExpanded"
        :class="{ expanded: isExpanded }"
      >
        <DdChevronRight size="14" class="json-toggle-icon" />
      </span>
      <span v-if="!isRoot" class="json-key">{{ keyName }}:</span>
      <span class="json-bracket">{{ isArray(data) ? '[' : '{' }}</span>
      <span v-if="!isExpanded" class="json-preview">
        {{ getPreview() }}
      </span>
      <span class="json-bracket">{{ isArray(data) ? ']' : '}' }}</span>
      
      <div v-if="isExpanded" class="json-children">
        <JsonNode
          v-for="(value, key) in data"
          :key="key"
          :data="value"
          :key-name="String(key)"
          :level="level + 1"
          :is-root="false"
        />
      </div>
    </div>
    
    <div v-else class="json-leaf">
      <span v-if="!isRoot" class="json-key">{{ keyName }}:</span>
      <span class="json-value" :class="getValueClass(data)">
        {{ formatValue(data) }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { DdChevronRight } from '@/components/ui/icon/ddCompatIcons'
// Props
const props = defineProps<{
  data: any
  keyName: string
  level: number
  isRoot: boolean
}>()

// 响应式数据
const isExpanded = ref(props.level < 2) // 默认展开前两级

// 方法
const toggleExpanded = () => {
  isExpanded.value = !isExpanded.value
}

const isObject = (value: any): boolean => {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

const isArray = (value: any): boolean => {
  return Array.isArray(value)
}

const getValueClass = (value: any): string => {
  if (value === null) return 'json-null'
  if (typeof value === 'boolean') return 'json-boolean'
  if (typeof value === 'number') return 'json-number'
  if (typeof value === 'string') return 'json-string'
  return ''
}

const formatValue = (value: any): string => {
  if (value === null) return 'null'
  if (typeof value === 'boolean') return String(value)
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') return `"${value}"`
  return String(value)
}

const getPreview = (): string => {
  if (isArray(props.data)) {
    const length = props.data.length
    return length === 0 ? '' : `${length} item${length > 1 ? 's' : ''}`
  } else if (isObject(props.data)) {
    const keys = Object.keys(props.data)
    const length = keys.length
    return length === 0 ? '' : `${length} key${length > 1 ? 's' : ''}`
  }
  return ''
}
</script>

<style scoped>
.json-node {
  margin: 2px 0;
}

.json-branch,
.json-leaf {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.json-toggle {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  width: 16px;
  height: 16px;
  justify-content: center;
  border-radius: 2px;
  transition: background-color 0.2s;
}

.json-toggle:hover {
  background-color: var(--surface-hover);
}

.json-toggle-icon {
  color: var(--text-color-secondary);
  transition: transform 0.2s;
}

.json-toggle.expanded .json-toggle-icon {
  transform: rotate(90deg);
}

.json-key {
  color: var(--blue-600);
  font-weight: 600;
}

.json-bracket {
  color: var(--text-color-secondary);
  font-weight: bold;
}

.json-preview {
  color: var(--text-color-secondary);
  font-style: italic;
  font-size: 0.8em;
  margin: 0 4px;
}

.json-value {
  font-weight: 500;
}

.json-value.json-string {
  color: var(--green-600);
}

.json-value.json-number {
  color: var(--blue-600);
}

.json-value.json-boolean {
  color: var(--purple-600);
}

.json-value.json-null {
  color: var(--text-color-secondary);
  font-style: italic;
}

.json-children {
  width: 100%;
}
</style>