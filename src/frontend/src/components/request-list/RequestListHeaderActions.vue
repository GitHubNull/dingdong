<!--
  请求列表表格头部操作组
  序号列开关 + 多选开关 + 清空历史 / 重置序号 / 调试元数据 / 表格概览
-->
<template>
  <div class="flex items-center gap-2">
    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      :class="{ 'active': modelValue }"
      @click="emit('update:modelValue', !modelValue)"
      :title="modelValue ? t('request.table.hideSequence') : t('request.table.showSequence')"
      :aria-label="t('request.table.sequenceColumn')"
    >
      <template #icon>
        <DdHashtag size="14" />
      </template>
    </GButton>

    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      :class="{ 'active': multiSelect }"
      @click="emit('toggle-multi-select')"
      :title="multiSelect ? t('request.table.disableMultiSelect') : t('request.table.enableMultiSelect')"
      :aria-label="t('request.table.multiSelect')"
    >
      <template #icon>
        <DdCheckboxMultipleSolid v-if="multiSelect" size="14" />
        <DdCheckboxMultiple v-else size="14" />
      </template>
    </GButton>

    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      @click="emit('clear-history')"
      :title="t('request.header.clearHistory')"
      :aria-label="t('request.header.clearHistory')"
    >
      <template #icon>
        <DdEraser size="14" />
      </template>
    </GButton>

    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      @click="emit('reset-sequence')"
      :title="t('request.header.resetSequence')"
      :aria-label="t('request.header.resetSequence')"
    >
      <template #icon>
        <DdRefresh size="14" />
      </template>
    </GButton>

    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      @click="emit('debug-metadata')"
      :title="t('request.header.debugMetadata')"
      :aria-label="t('request.header.debugMetadata')"
    >
      <template #icon>
        <DdInfo size="14" />
      </template>
    </GButton>

    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      @click="emit('open-overview')"
      :title="t('request.header.openOverview')"
      :aria-label="t('request.header.openOverview')"
    >
      <template #icon>
        <DdTable size="14" />
      </template>
    </GButton>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { DdCheckboxMultiple, DdCheckboxMultipleSolid, DdEraser, DdHashtag, DdInfo, DdRefresh, DdTable } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'

const { t } = useI18n()

interface Props {
  /** 是否显示表格序号列 */
  modelValue: boolean
  /** 是否开启多选模式 */
  multiSelect: boolean
}

defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'toggle-multi-select': []
  'clear-history': []
  'reset-sequence': []
  'debug-metadata': []
  'open-overview': []
}>()
</script>
