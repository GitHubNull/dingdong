<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AdvancedSearchConfig, AdvancedSearchFields } from '@/composables/requestFilterTypes'
import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import { DdSearch } from '@/components/ui/icon/ddCompatIcons'
const props = defineProps<{ modelValue: AdvancedSearchConfig }>()
const emit = defineEmits<{ 'update:modelValue': [value: AdvancedSearchConfig] }>()

const { t } = useI18n()
const SEARCH_FIELD_KEYS = ['url', 'requestHeaders', 'responseHeaders', 'requestBody', 'responseBody', 'note'] as const
const fieldOptions = computed<Array<{ key: keyof AdvancedSearchFields; label: string; description: string }>>(() =>
  SEARCH_FIELD_KEYS.map(key => ({
    key: key as keyof AdvancedSearchFields,
    label: t(`filter.search.fieldLabels.${key}`),
    description: t(`filter.search.fieldDescriptions.${key}`)
  }))
)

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
    <header class="section-heading">
      <span class="section-icon"><DdSearch size="16" /></span>
      <div class="heading-body">
        <div class="heading-title">
          <h4 id="advanced-search-title">{{ t('filter.search.title') }}</h4>
          <span class="server-badge">{{ t('filter.search.backgroundBadge') }}</span>
        </div>
        <p>{{ t('filter.search.hint') }}</p>
      </div>
    </header>

    <div class="search-content">
      <GInput :model-value="modelValue.term" :label="t('filter.search.termLabel')" :placeholder="t('filter.search.termPlaceholder')" clearable
        @update:model-value="update({ term: $event })" />

      <div class="option-group" :aria-label="t('filter.search.options')">
        <GCheckbox :model-value="modelValue.regex" :label="t('filter.search.regex')"
          @update:model-value="update({ regex: $event })" />
        <GCheckbox :model-value="modelValue.caseSensitive" :label="t('filter.search.caseSensitive')"
          @update:model-value="update({ caseSensitive: $event })" />
        <GCheckbox :model-value="modelValue.wholeWord" :label="t('filter.search.wholeWord')"
          @update:model-value="update({ wholeWord: $event })" />
        <GCheckbox :model-value="modelValue.negative" :label="t('filter.search.negative')" variant="warning"
          @update:model-value="update({ negative: $event })" />
      </div>

      <div class="fields-heading">
        <span>{{ t('filter.search.fields') }}</span>
        <small>{{ t('filter.search.fieldsHint') }}</small>
      </div>
      <div class="field-grid">
        <div v-for="field in fieldOptions" :key="field.key" class="field-option">
          <GCheckbox :model-value="modelValue.fields[field.key]" :label="field.label"
            @update:model-value="updateField(field.key, $event)" />
          <span>{{ field.description }}</span>
        </div>
      </div>

      <p v-if="modelValue.negative" class="negative-hint">
        {{ t('filter.search.negativeHint') }}
      </p>
    </div>
  </section>
</template>

<style scoped>
.search-form { @apply flex flex-col gap-4 rounded-lg border border-amber-200 bg-white p-4; }
.section-heading { @apply flex items-start gap-2.5; }
.section-icon { @apply flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-amber-50 text-amber-600; }
.heading-body { @apply min-w-0 flex-1; }
.heading-title { @apply flex items-center gap-2; }
.heading-title h4 { @apply text-sm font-semibold text-gray-800; }
.server-badge { @apply rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700; }
.section-heading p { @apply mt-1 text-xs leading-5 text-gray-500; }
.search-content { @apply flex flex-col gap-4 md:pl-[38px]; }
.option-group { @apply flex flex-wrap gap-x-5 gap-y-2 rounded-lg bg-gray-50 p-3; }
.fields-heading { @apply flex items-center justify-between gap-3 text-sm font-medium text-gray-700; }
.fields-heading small { @apply text-xs font-normal text-gray-400; }
.field-grid { @apply grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3; }
.field-option { @apply rounded-lg border border-gray-200 px-3 py-2; }
.field-option > span { @apply ml-6 block text-xs text-gray-400; }
.negative-hint { @apply rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-700; }
</style>
