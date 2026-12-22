<!--
  「发送到比较」悬停子菜单：请求/响应 × 左侧/右侧（右键菜单与流量日志共用样式）
-->
<template>
  <div ref="rootRef" class="relative group" @pointerenter="updateFlip">
    <div class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100">
      <div class="flex items-center gap-3">
        <DdScales size="14" />
        {{ label }}
      </div>
      <DdChevronRight size="14" />
    </div>

    <div
      class="absolute top-0 min-w-[150px] rounded-lg border border-gray-200 bg-white py-2 opacity-0 invisible shadow-lg transition-all group-hover:visible group-hover:opacity-100"
      :class="flipLeft ? 'right-full mr-1' : 'left-full ml-1'"
    >
      <div
        v-for="option in options"
        :key="`${option.type}-${option.side}`"
        class="flex cursor-pointer items-center gap-3 px-4 py-1.5 text-sm transition-colors"
        :class="isDisabled(option.type) ? 'text-gray-300 cursor-not-allowed' : 'text-gray-700 hover:bg-gray-100'"
        @click.stop="pick(option.type, option.side)"
      >
        {{ option.label }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdChevronRight, DdScales } from '@/components/ui/icon/ddCompatIcons'
import type { MessageType } from '@/components/repeater/composables/messageBytes'
import type { ComparerSide } from '@/stores/comparer'

const props = defineProps<{
  label: string
  responseDisabled?: boolean
}>()

const emit = defineEmits<{
  pick: [type: MessageType, side: ComparerSide]
}>()

const { t } = useI18n()
const rootRef = ref<HTMLElement | null>(null)
const flipLeft = ref(false)

function updateFlip(): void {
  const rect = rootRef.value?.getBoundingClientRect()
  if (!rect) return
  flipLeft.value = rect.right + 160 > window.innerWidth
}

const options = computed(() => [
  { type: 'request' as const, side: 'left' as const, label: t('comparer.send.requestLeft') },
  { type: 'request' as const, side: 'right' as const, label: t('comparer.send.requestRight') },
  { type: 'response' as const, side: 'left' as const, label: t('comparer.send.responseLeft') },
  { type: 'response' as const, side: 'right' as const, label: t('comparer.send.responseRight') }
])

function isDisabled(type: MessageType): boolean {
  return type === 'response' && Boolean(props.responseDisabled)
}

function pick(type: MessageType, side: ComparerSide): void {
  if (isDisabled(type)) return
  emit('pick', type, side)
}
</script>
