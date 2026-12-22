<script lang="ts">
export function toDateTimeLocal(value?: Date): string {
  if (!value || Number.isNaN(value.getTime())) return ''
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

export function parseExtensionList(value: string): string[] {
  return [...new Set(value.split(/[\s,]+/).map(item => item.trim()).filter(Boolean))]
}
</script>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FilterConfig, MimeSource, ResponseFilter, TriStateFilter } from '@/composables/requestFilterTypes'
import { scopeStore } from '@/stores/scope'
import { COLOR_MARK_OPTIONS, colorMarkLabel } from '@/utils/colorMarks'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GMultiSelect from '@/components/common/ui/GMultiSelect.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import { DdArrowRight, DdEdit, DdFileText, DdList, DdScope, DdSearch } from '@/components/ui/icon/ddCompatIcons'
import { normalizeFilterConfig, type FilterConfigInput } from './filterFormUtils'

const { t } = useI18n()

const props = withDefaults(
  defineProps<{ modelValue: FilterConfig; surface?: 'httpHistory' | 'traffic' }>(),
  { surface: 'httpHistory' }
)
const emit = defineEmits<{
  'update:modelValue': [value: FilterConfig]
  'open-target': []
}>()

const showSource = computed(() => props.surface === 'traffic')
const methodOptions = computed(() =>
  ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'].map(value => ({ value, label: value }))
)
const statusOptions = computed(() => [
  { value: '200-299', label: t('filter.meta.status2xx') },
  { value: '300-399', label: t('filter.meta.status3xx') },
  { value: '400-499', label: t('filter.meta.status4xx') },
  { value: '500-599', label: t('filter.meta.status5xx') }
])
const sourceOptions = computed(() => [
  { value: '', label: t('filter.meta.allSources') },
  { value: 'proxy', label: t('filter.meta.sourceProxy') },
  { value: 'replay', label: t('filter.meta.sourceReplay') },
  { value: 'plugin', label: t('filter.meta.sourcePlugin') }
])
const responseOptions = computed(() => [
  { value: 'any', label: t('filter.meta.responseAny') },
  { value: 'present', label: t('filter.meta.responsePresent') },
  { value: 'missing', label: t('filter.meta.responseMissing') }
])
const triStateOptions = computed(() => [
  { value: 'any', label: t('filter.meta.triAny') },
  { value: 'yes', label: t('filter.meta.triYes') },
  { value: 'no', label: t('filter.meta.triNo') }
])
const mimeSourceOptions = computed(() => [
  { value: 'either', label: t('filter.meta.mimeEither') },
  { value: 'request', label: t('filter.meta.mimeRequest') },
  { value: 'response', label: t('filter.meta.mimeResponse') }
])
const noteOptions = computed(() => [
  { value: 'any', label: t('filter.meta.noteAny') },
  { value: 'with', label: t('filter.meta.noteWith') },
  { value: 'without', label: t('filter.meta.noteWithout') }
])
const mimeOptions = [
  ['html', 'HTML'], ['script', 'Script'], ['xml', 'XML/JSON'], ['css', 'CSS'],
  ['text', 'Text'], ['image', 'Image'], ['binary', 'Binary']
]
const scopeSummary = computed(() => {
  const config = scopeStore.saved.value
  const includes = config.includes.filter(rule => rule.enabled).length
  const excludes = config.excludes.filter(rule => rule.enabled).length
  return t('filter.meta.scopeSummary', { includes, excludes })
})
onMounted(() => { void scopeStore.load() })

function update(patch: FilterConfigInput) {
  emit('update:modelValue', normalizeFilterConfig({ ...props.modelValue, ...patch }))
}
function updateDate(key: 'start' | 'end', value: string) {
  update({ timeRange: { ...props.modelValue.timeRange, [key]: value ? new Date(value) : undefined } })
}
function updateSize(key: 'min' | 'max', value: number | undefined) {
  update({ sizeRange: { ...props.modelValue.sizeRange, [key]: value } })
}
function updateList(key: 'extensionShow' | 'extensionHide', value: string) {
  update({ [key]: parseExtensionList(value) })
}
function toggleValue(key: 'mimeTypes' | 'colors', value: string, checked: boolean) {
  const current = props.modelValue[key]
  update({ [key]: checked ? [...new Set([...current, value])] : current.filter(item => item !== value) })
}
</script>

<template>
  <div class="metadata-form">
    <p class="and-hint">{{ t('filter.meta.allInOne') }}</p>

    <section class="filter-section">
      <header class="section-heading">
        <span class="section-icon"><DdSearch size="16" /></span>
        <div>
          <h4 class="section-title">{{ t('filter.meta.quickSection') }}</h4>
          <p class="section-subtitle">{{ t('filter.meta.quickSectionHint') }}</p>
        </div>
      </header>
      <div class="form-grid three-columns">
        <GInput class="span-two" :model-value="modelValue.search" :label="t('filter.meta.quickSearch')"
          :placeholder="t('filter.meta.quickSearchPlaceholder')" @update:model-value="update({ search: $event })" />
        <GMultiSelect :model-value="modelValue.method" :options="methodOptions" :label="t('filter.meta.method')"
          :placeholder="t('filter.meta.allMethods')" @update:model-value="update({ method: $event })" />
        <GMultiSelect :model-value="modelValue.statusCode" :options="statusOptions" :label="t('filter.meta.statusGroup')"
          :placeholder="t('filter.meta.allStatus')" @update:model-value="update({ statusCode: $event })" />
        <GInput :model-value="modelValue.host" :label="t('filter.meta.host')" placeholder="example.com"
          @update:model-value="update({ host: $event })" />
        <GInput :model-value="modelValue.statusExpression" :label="t('filter.meta.statusExpression')"
          :placeholder="t('filter.meta.statusExpressionPlaceholder')" @update:model-value="update({ statusExpression: $event })" />
        <GInput :model-value="modelValue.contentType" :label="t('filter.meta.contentType')" placeholder="application/json"
          @update:model-value="update({ contentType: $event })" />
        <template v-if="showSource">
          <GSelect :model-value="modelValue.source" :label="t('filter.meta.source')" :options="sourceOptions"
            @update:model-value="update({ source: $event as FilterConfig['source'] })" />
          <GInput v-if="modelValue.source === 'plugin'" :model-value="modelValue.pluginName"
            :label="t('filter.meta.pluginName')" :placeholder="t('filter.meta.pluginNamePlaceholder')"
            @update:model-value="update({ pluginName: $event })" />
        </template>
      </div>
    </section>

    <section class="filter-section">
      <header class="section-heading">
        <span class="section-icon"><DdList size="16" /></span>
        <div>
          <h4 class="section-title">{{ t('filter.meta.message') }}</h4>
          <p class="section-subtitle">{{ t('filter.meta.messageHint') }}</p>
        </div>
      </header>
      <div class="form-grid four-columns">
        <GSelect :model-value="modelValue.response" :label="t('filter.meta.response')" :options="responseOptions"
          @update:model-value="update({ response: $event as ResponseFilter })" />
        <GSelect :model-value="modelValue.parameterized" :label="t('filter.meta.parameterized')" :options="triStateOptions"
          @update:model-value="update({ parameterized: $event as TriStateFilter })" />
        <GSelect :model-value="modelValue.urlParams" :label="t('filter.meta.urlParams')" :options="triStateOptions"
          @update:model-value="update({ urlParams: $event as TriStateFilter })" />
        <GSelect :model-value="modelValue.bodyParams" :label="t('filter.meta.bodyParams')" :options="triStateOptions"
          @update:model-value="update({ bodyParams: $event as TriStateFilter })" />
      </div>
      <div class="range-grid">
        <label class="native-field"><span>{{ t('filter.meta.startTime') }}</span><input :value="toDateTimeLocal(modelValue.timeRange?.start)"
          type="datetime-local" @input="updateDate('start', ($event.target as HTMLInputElement).value)" /></label>
        <label class="native-field"><span>{{ t('filter.meta.endTime') }}</span><input :value="toDateTimeLocal(modelValue.timeRange?.end)"
          type="datetime-local" @input="updateDate('end', ($event.target as HTMLInputElement).value)" /></label>
        <div><span class="field-label">{{ t('filter.meta.minSize') }}</span><GNumberInput :model-value="modelValue.sizeRange?.min"
          :min="0" :controls="false" :placeholder="t('filter.meta.noLimit')" @update:model-value="updateSize('min', $event)" /></div>
        <div><span class="field-label">{{ t('filter.meta.maxSize') }}</span><GNumberInput :model-value="modelValue.sizeRange?.max"
          :min="0" :controls="false" :placeholder="t('filter.meta.noLimit')" @update:model-value="updateSize('max', $event)" /></div>
      </div>
    </section>

    <section class="filter-section">
      <header class="section-heading">
        <span class="section-icon"><DdFileText size="16" /></span>
        <div>
          <h4 class="section-title">{{ t('filter.meta.mime') }}</h4>
          <p class="section-subtitle">{{ t('filter.meta.mimeHint') }}</p>
        </div>
      </header>
      <div class="form-grid two-columns">
        <GSelect :model-value="modelValue.mimeSource" :label="t('filter.meta.mimeSource')" :options="mimeSourceOptions"
          @update:model-value="update({ mimeSource: $event as MimeSource })" />
        <GInput :model-value="modelValue.customMime" :label="t('filter.meta.customMime')" :placeholder="t('filter.meta.customMimePlaceholder')"
          @update:model-value="update({ customMime: $event })" />
      </div>
      <div class="check-row" :aria-label="t('filter.meta.mimeTypes')">
        <GCheckbox v-for="[value, label] in mimeOptions" :key="value" :model-value="modelValue.mimeTypes.includes(value)"
          :label="label" size="small" @update:model-value="toggleValue('mimeTypes', value, $event)" />
      </div>
      <div class="form-grid two-columns">
        <GInput :model-value="modelValue.extensionShow.join(', ')" :label="t('filter.meta.extensionShow')" placeholder="js, css, (none)"
          @update:model-value="updateList('extensionShow', $event)" />
        <GInput :model-value="modelValue.extensionHide.join(', ')" :label="t('filter.meta.extensionHide')" placeholder="png, jpg, (none)"
          @update:model-value="updateList('extensionHide', $event)" />
      </div>
    </section>

    <section class="filter-section">
      <header class="section-heading">
        <span class="section-icon"><DdEdit size="16" /></span>
        <div>
          <h4 class="section-title">{{ t('filter.meta.noteSection') }}</h4>
          <p class="section-subtitle">{{ t('filter.meta.noteHint') }}</p>
        </div>
      </header>
      <div class="form-grid three-columns">
        <GSelect :model-value="modelValue.noteCondition" :label="t('filter.meta.noteCondition')" :options="noteOptions"
          @update:model-value="update({ noteCondition: $event as FilterConfig['noteCondition'] })" />
        <GInput :model-value="modelValue.noteSearch" :label="t('filter.meta.noteSearch')" :placeholder="t('filter.meta.noteSearchPlaceholder')"
          @update:model-value="update({ noteSearch: $event })" />
        <GInput :model-value="modelValue.listenerPorts" :label="t('filter.meta.listenerPorts')" :placeholder="t('filter.meta.listenerPortsPlaceholder')"
          @update:model-value="update({ listenerPorts: $event })" />
      </div>
      <div class="color-filter-row" :aria-label="t('filter.meta.colors')">
        <GCheckbox v-for="color in COLOR_MARK_OPTIONS" :key="color.value"
          :model-value="modelValue.colors.includes(color.value)" size="small"
          @update:model-value="toggleValue('colors', color.value, $event)">
          <span class="color-option-label">
            <span class="color-swatch" :class="{ 'color-swatch--empty': color.value === 'none' }"
              :style="{ backgroundColor: color.color }" aria-hidden="true"></span>
            {{ colorMarkLabel(color.value) }}
          </span>
        </GCheckbox>
      </div>
    </section>

    <section class="scope-card">
      <div class="scope-heading"><DdScope size="18" /><strong>{{ t('filter.meta.scopeTitle') }}</strong></div>
      <GCheckbox :model-value="modelValue.inScopeOnly" :label="t('filter.meta.inScopeOnly')"
        @update:model-value="update({ inScopeOnly: $event })" />
      <p>{{ scopeSummary }}{{ t('filter.meta.scopeHint') }}</p>
      <GButton variant="toolbar" size="sm" @click="emit('open-target')">
        {{ t('filter.meta.manageScope') }}<template #icon><DdArrowRight size="14" /></template>
      </GButton>
    </section>
  </div>
</template>

<style scoped>
.metadata-form { @apply flex flex-col gap-4; }
.and-hint { @apply rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs leading-5 text-blue-700; }
.filter-section { @apply rounded-lg border border-gray-200 bg-white p-4; }
.section-heading { @apply mb-3 flex items-start gap-2.5; }
.section-icon { @apply flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600; }
.section-title { @apply text-sm font-semibold text-gray-800; }
.section-subtitle { @apply mt-0.5 text-xs text-gray-500; }
.form-grid { @apply grid grid-cols-1 gap-3 md:grid-cols-2; }
.three-columns { @apply lg:grid-cols-3; }
.four-columns { @apply lg:grid-cols-4; }
.two-columns { @apply mb-3; }
.span-two { @apply md:col-span-2; }
.range-grid { @apply mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4; }
.native-field { @apply flex flex-col gap-1 text-sm font-medium text-gray-700; }
.native-field input { @apply h-9 rounded-lg border border-gray-300 px-2 text-xs font-normal focus:border-blue-500 focus:outline-none; }
.field-label { @apply mb-1 block text-sm font-medium text-gray-700; }
.check-row { @apply mb-3 flex flex-wrap gap-x-4 gap-y-2; }
.color-filter-row { @apply mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-gray-100 pt-3; }
.color-option-label { @apply flex items-center gap-1.5; }
.color-swatch { @apply inline-block h-3 w-3 shrink-0 rounded-full border border-black/10; }
.color-swatch--empty { @apply border-gray-300; }
.scope-card { @apply flex flex-col items-start gap-3 rounded-lg border border-blue-100 bg-blue-50 p-4; }
.scope-heading { @apply flex items-center gap-2 text-sm text-blue-800; }
.scope-card p { @apply text-xs leading-5 text-blue-700; }
</style>
