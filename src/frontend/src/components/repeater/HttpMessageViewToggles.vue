<!--
  报文显示开关组：换行符 → 软换行 → 行号（从左到右）
-->
<template>
  <button
    class="action-btn"
    :class="{ active: showEol }"
    :disabled="textDisabled"
    @click="emit('update:showEol', !showEol)"
    :title="t('repeater.msgSection.toggleEol')"
    :aria-label="t('repeater.msgSection.toggleEol')"
  >
    <RiParagraph size="14" />
  </button>
  <button
    class="action-btn"
    :class="{ active: softWrap }"
    :disabled="textDisabled"
    @click="emit('update:softWrap', !softWrap)"
    :title="t('repeater.msgSection.toggleSoftWrap')"
    :aria-label="t('repeater.msgSection.toggleSoftWrap')"
  >
    <RiTextWrap size="14" />
  </button>
  <button
    class="action-btn"
    :class="{ active: showLineNumbers }"
    :disabled="lineNumbersDisabled"
    @click="emit('update:showLineNumbers', !showLineNumbers)"
    :title="t('repeater.msgSection.toggleLineNumbers')"
    :aria-label="t('repeater.msgSection.toggleLineNumbers')"
  >
    <RiListOrdered size="14" />
  </button>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RiListOrdered, RiParagraph, RiTextWrap } from '@remixicon/vue'

const { t } = useI18n()

interface Props {
  showEol: boolean
  softWrap: boolean
  showLineNumbers: boolean
  textDisabled?: boolean
  lineNumbersDisabled?: boolean
}

withDefaults(defineProps<Props>(), {
  textDisabled: false,
  lineNumbersDisabled: false
})

const emit = defineEmits<{
  'update:showEol': [value: boolean]
  'update:softWrap': [value: boolean]
  'update:showLineNumbers': [value: boolean]
}>()
</script>

<style scoped src="./HttpMessageViewToggles.styles.css"></style>
