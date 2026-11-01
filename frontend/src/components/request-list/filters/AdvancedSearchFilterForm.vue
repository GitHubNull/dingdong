<script setup lang="ts">
import type { AdvancedSearchConfig, AdvancedSearchFields } from '@/composables/requestFilterTypes'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import { RiSearchLine } from '@remixicon/vue'

const props = defineProps<{ modelValue: AdvancedSearchConfig }>()
const emit = defineEmits<{ 'update:modelValue': [value: AdvancedSearchConfig] }>()

const fieldOptions: Array<{ key: keyof AdvancedSearchFields; label: string; description: string }> = [
  { key: 'url', label: 'URL', description: '完整请求地址与路径' },
  { key: 'requestHeaders', label: '请求头', description: '请求头名称和值' },
  { key: 'responseHeaders', label: '响应头', description: '响应头名称和值' },
  { key: 'requestBody', label: '请求正文', description: '原始请求 Body' },
  { key: 'responseBody', label: '响应正文', description: '解压后的响应 Body' },
  { key: 'note', label: '备注', description: '用户添加的请求备注' }
]

function update(patch: Partial<Omit<AdvancedSearchConfig, 'fields'>>) {
  emit('update:modelValue', {
    ...props.modelValue,
    ...patch,
    fields: { ...props.modelValue.fields }
  })
}
function updateField(key: keyof AdvancedSearchFields, value: boolean) {
  emit('update:modelValue', {
    ...props.modelValue,
    fields: { ...props.modelValue.fields, [key]: value }
  })
}
</script>

<template>
  <section class="search-form" aria-labelledby="advanced-search-title">
    <div class="search-heading">
      <RiSearchLine size="20" />
      <div>
        <h4 id="advanced-search-title">高级搜索</h4>
        <p>在所选字段中查找内容；多个字段之间为“任一字段匹配”。</p>
      </div>
    </div>

    <GInput :model-value="modelValue.term" label="搜索内容" placeholder="文本或正则表达式" clearable
      @update:model-value="update({ term: $event })" />

    <div class="option-group" aria-label="搜索选项">
      <GCheckbox :model-value="modelValue.regex" label="正则表达式"
        @update:model-value="update({ regex: $event })" />
      <GCheckbox :model-value="modelValue.caseSensitive" label="区分大小写"
        @update:model-value="update({ caseSensitive: $event })" />
      <GCheckbox :model-value="modelValue.wholeWord" label="全词匹配"
        @update:model-value="update({ wholeWord: $event })" />
      <GCheckbox :model-value="modelValue.negative" label="排除匹配项" variant="warning"
        @update:model-value="update({ negative: $event })" />
    </div>

    <div class="fields-heading">
      <span>搜索字段</span>
      <small>填写搜索内容时至少选择一个字段</small>
    </div>
    <div class="field-grid">
      <div v-for="field in fieldOptions" :key="field.key" class="field-option">
        <GCheckbox :model-value="modelValue.fields[field.key]" :label="field.label"
          @update:model-value="updateField(field.key, $event)" />
        <span>{{ field.description }}</span>
      </div>
    </div>

    <p v-if="modelValue.negative" class="negative-hint">
      排除模式会保留未匹配搜索内容的请求，因此必须填写搜索内容。
    </p>
  </section>
</template>

<style scoped>
.search-form { @apply flex flex-col gap-4 rounded-lg border border-gray-200 bg-white p-4; }
.search-heading { @apply flex items-start gap-3 text-blue-600; }
.search-heading h4 { @apply text-sm font-semibold text-gray-800; }
.search-heading p { @apply mt-1 text-xs leading-5 text-gray-500; }
.option-group { @apply flex flex-wrap gap-x-5 gap-y-2 rounded-lg bg-gray-50 p-3; }
.fields-heading { @apply flex items-center justify-between gap-3 text-sm font-medium text-gray-700; }
.fields-heading small { @apply text-xs font-normal text-gray-400; }
.field-grid { @apply grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3; }
.field-option { @apply rounded-lg border border-gray-200 px-3 py-2; }
.field-option > span { @apply ml-6 block text-xs text-gray-400; }
.negative-hint { @apply rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-700; }
</style>
