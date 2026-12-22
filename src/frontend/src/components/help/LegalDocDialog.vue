<template>
  <GModal
    :model-value="modelValue"
    :title="title"
    :width="760"
    height="70vh"
    draggable
    resizable
    maximizable
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="legal-doc">
      <pre v-if="doc === 'license' && docText" class="legal-doc__license">{{ docText }}</pre>
      <template v-else-if="doc === 'disclaimer' && docText">
        <div v-for="(block, index) in disclaimerBlocks" :key="index">
          <h1 v-if="block.type === 'h1'" class="legal-doc__h1">{{ block.text }}</h1>
          <h2 v-else-if="block.type === 'h2'" class="legal-doc__h2">{{ block.text }}</h2>
          <h3 v-else-if="block.type === 'h3'" class="legal-doc__h3">{{ block.text }}</h3>
          <hr v-else-if="block.type === 'hr'" class="legal-doc__hr" />
          <ul v-else-if="block.type === 'list'" class="legal-doc__list">
            <li v-for="(item, itemIndex) in block.items" :key="itemIndex" class="legal-doc__li">
              <LegalInlines :inlines="item" />
            </li>
          </ul>
          <blockquote v-else-if="block.type === 'quote'" class="legal-doc__quote">
            <p v-for="(line, lineIndex) in block.lines" :key="lineIndex">
              <LegalInlines :inlines="line" />
            </p>
          </blockquote>
          <p v-else class="legal-doc__p">
            <LegalInlines :inlines="block.inlines || []" />
          </p>
        </div>
      </template>
      <p v-else class="legal-doc__empty">{{ t('help.legal.loadFailed') }}</p>
    </div>
  </GModal>
</template>

<script setup lang="ts">
import { computed, onUnmounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import LegalInlines from './LegalInlines.vue'
import { useNestedModalGuard } from '@/components/intruder/useNestedModalGuard'
import { getLegalDocs } from '@/utils/legalDocs'
import { parseMarkdownLite } from '@/utils/markdownLite'

interface Props {
  modelValue: boolean
  doc: 'license' | 'disclaimer'
}

const props = withDefaults(defineProps<Props>(), { doc: 'license' })
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const { t, locale } = useI18n()
const docs = getLegalDocs()

const title = computed(() =>
  props.doc === 'license' ? t('help.legal.licenseTitle') : t('help.legal.disclaimerTitle')
)

const docText = computed(() => {
  if (props.doc === 'license') return docs.license
  return locale.value === 'en-US' ? docs.disclaimer.en : docs.disclaimer.zh
})

const disclaimerBlocks = computed(() =>
  props.doc === 'disclaimer' && docText.value ? parseMarkdownLite(docText.value) : []
)

// 打开期间登记嵌套弹窗，外层「关于」据此关闭自身的 Esc，避免一键连关两层
const { open: guardOpen, close: guardClose } = useNestedModalGuard()
watch(
  () => props.modelValue,
  (visible) => {
    if (visible) guardOpen()
    else guardClose()
  }
)
onUnmounted(() => {
  if (props.modelValue) guardClose()
})
</script>

<style scoped>
.legal-doc__license {
  @apply whitespace-pre-wrap break-words font-mono text-xs leading-5 text-gray-700;
}

.legal-doc__h1 {
  @apply mb-3 text-lg font-semibold text-gray-900;
}

.legal-doc__h2 {
  @apply mb-1 mt-4 text-sm font-semibold text-gray-900;
}

.legal-doc__h3 {
  @apply mb-1 mt-3 text-sm font-medium text-gray-900;
}

.legal-doc__p {
  @apply mb-2 text-sm leading-6 text-gray-700;
}

.legal-doc__quote {
  @apply mb-3 border-l-2 border-gray-300 pl-3 text-sm leading-6 text-gray-500;
}

.legal-doc__list {
  @apply mb-2 list-disc pl-5 text-sm leading-6 text-gray-700;
}

.legal-doc__li {
  @apply mb-1;
}

.legal-doc__hr {
  @apply my-4 border-gray-200;
}

.legal-doc__empty {
  @apply py-8 text-center text-sm text-gray-500;
}
</style>
