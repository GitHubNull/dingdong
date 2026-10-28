<!--
  请求列表表格头部操作组
  序号列开关 + 清空历史 / 重置序号 / 调试元数据
-->
<template>
  <div class="flex items-center gap-2">
    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      :class="{ 'active': modelValue }"
      @click="emit('update:modelValue', !modelValue)"
      :title="modelValue ? '隐藏序号列' : '显示序号列'"
      aria-label="序号列"
    >
      <template #icon>
        <RiHashtag size="14" />
      </template>
    </GButton>

    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      @click="emit('clear-history')"
      title="清空所有历史记录"
      aria-label="清空所有历史记录"
    >
      <template #icon>
        <RiEraserLine size="14" />
      </template>
    </GButton>

    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      @click="emit('reset-sequence')"
      title="重置数据序号"
      aria-label="重置数据序号"
    >
      <template #icon>
        <RiRefreshLine size="14" />
      </template>
    </GButton>

    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      @click="emit('debug-metadata')"
      title="调试元数据"
      aria-label="调试元数据"
    >
      <template #icon>
        <RiInformationLine size="14" />
      </template>
    </GButton>
  </div>
</template>

<script setup lang="ts">
import { RiHashtag, RiEraserLine, RiRefreshLine, RiInformationLine } from '@remixicon/vue'
import GButton from '../ui/basic/GButton.vue'

interface Props {
  /** 是否显示表格序号列 */
  modelValue: boolean
}

defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'clear-history': []
  'reset-sequence': []
  'debug-metadata': []
}>()
</script>
