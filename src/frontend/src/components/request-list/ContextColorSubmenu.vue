<!--
  右键菜单颜色子菜单（批量标记 / 单条标记共用）：
  hover 展开的左侧跟随子面板，颜色圆点 + 文案，末行清除。
-->
<template>
  <div class="relative group">
    <div class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100">
      <div class="flex items-center gap-3">
        <DdPalette size="14" />
        {{ label }}
      </div>
      <DdChevronRight size="14" />
    </div>

    <div class="absolute left-full top-0 ml-1 min-w-[130px] rounded-lg border border-gray-200 bg-white py-2 opacity-0 invisible shadow-lg transition-all group-hover:visible group-hover:opacity-100">
      <div
        v-for="option in colors"
        :key="option.value"
        class="flex cursor-pointer items-center gap-3 px-4 py-1 text-sm text-gray-700 transition-colors hover:bg-gray-100"
        @click.stop="emit('select', option.value)"
      >
        <div class="h-3 w-3 rounded-full" :style="{ backgroundColor: option.color }"></div>
        {{ option.label }}
      </div>
      <div class="my-1 h-px bg-gray-200"></div>
      <div
        class="flex cursor-pointer items-center gap-3 px-4 py-1 text-sm text-gray-700 transition-colors hover:bg-gray-100"
        @click.stop="emit('clear')"
      >
        <div class="h-3 w-3 rounded-full border border-gray-300 bg-white"></div>
        {{ clearLabel }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { DdChevronRight, DdPalette } from '@/components/ui/icon/ddCompatIcons'
import type { ColorOption } from './contextColorOptions'

defineProps<{
  label: string
  colors: ColorOption[]
  clearLabel: string
}>()

const emit = defineEmits<{
  select: [value: string]
  clear: []
}>()
</script>
