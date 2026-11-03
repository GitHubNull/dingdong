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
import type { FilterConfig, MimeSource, ResponseFilter, TriStateFilter } from '@/composables/requestFilterTypes'
import { scopeStore } from '@/stores/scope'
import { COLOR_MARK_OPTIONS } from '@/utils/colorMarks'
import GButton from '@/components/ui/basic/GButton.vue'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GNumberInput from '@/components/ui/basic/GNumberInput.vue'
import GSelect from '@/components/ui/basic/GSelect.vue'
import { RiArrowRightLine, RiFocus3Line } from '@remixicon/vue'
import { normalizeFilterConfig, type FilterConfigInput } from './filterFormUtils'

const props = defineProps<{ modelValue: FilterConfig }>()
const emit = defineEmits<{
  'update:modelValue': [value: FilterConfig]
  'open-target': []
}>()

const methodOptions = ['', 'GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'].map(value => ({
  value, label: value || '所有方法'
}))
const statusOptions = [
  ['', '所有状态'], ['200-299', '2xx 成功'], ['300-399', '3xx 重定向'],
  ['400-499', '4xx 客户端错误'], ['500-599', '5xx 服务器错误']
].map(([value, label]) => ({ value, label }))
const sourceOptions = [
  { value: '', label: '全部来源' },
  { value: 'proxy', label: '代理（含 WebSocket 握手）' },
  { value: 'replay', label: '重放' },
  { value: 'plugin', label: '插件' }
]
const responseOptions = [
  { value: 'any', label: '不限' }, { value: 'present', label: '有响应' }, { value: 'missing', label: '无响应' }
]
const triStateOptions = [
  { value: 'any', label: '不限' }, { value: 'yes', label: '是' }, { value: 'no', label: '否' }
]
const mimeSourceOptions = [
  { value: 'either', label: '请求或响应' }, { value: 'request', label: '仅请求' }, { value: 'response', label: '仅响应' }
]
const noteOptions = [
  { value: 'any', label: '不限' }, { value: 'with', label: '有备注' }, { value: 'without', label: '无备注' }
]
const mimeOptions = [
  ['html', 'HTML'], ['script', 'Script'], ['xml', 'XML/JSON'], ['css', 'CSS'],
  ['text', 'Text'], ['image', 'Image'], ['binary', 'Binary']
]
const scopeSummary = computed(() => {
  const config = scopeStore.saved.value
  const includes = config.includes.filter(rule => rule.enabled).length
  const excludes = config.excludes.filter(rule => rule.enabled).length
  return `当前已保存：${includes} 条包含规则、${excludes} 条排除规则`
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
    <section class="filter-section">
      <h4 class="section-title">基本匹配</h4>
      <div class="form-grid three-columns">
        <GInput :model-value="modelValue.search" label="快速搜索" placeholder="URL、方法、主机或路径"
          @update:model-value="update({ search: $event })" />
        <GSelect :model-value="modelValue.method" label="HTTP 方法" :options="methodOptions"
          @update:model-value="update({ method: String($event) })" />
        <GSelect :model-value="modelValue.source" label="来源" :options="sourceOptions"
          @update:model-value="update({ source: $event as FilterConfig['source'] })" />
        <GInput v-if="modelValue.source === 'plugin'" :model-value="modelValue.pluginName" label="插件名称"
          placeholder="留空匹配全部插件流量" @update:model-value="update({ pluginName: $event })" />
        <GInput :model-value="modelValue.host" label="主机名" placeholder="example.com"
          @update:model-value="update({ host: $event })" />
        <GSelect :model-value="modelValue.statusCode" label="状态码分组" :options="statusOptions"
          @update:model-value="update({ statusCode: String($event) })" />
        <GInput :model-value="modelValue.contentType" label="Content-Type 包含" placeholder="application/json"
          @update:model-value="update({ contentType: $event })" />
        <GInput :model-value="modelValue.statusExpression" label="状态码表达式" placeholder="200, 201-299, 404"
          @update:model-value="update({ statusExpression: $event })" />
      </div>
    </section>

    <section class="filter-section">
      <h4 class="section-title">请求与响应</h4>
      <div class="form-grid four-columns">
        <GSelect :model-value="modelValue.response" label="响应状态" :options="responseOptions"
          @update:model-value="update({ response: $event as ResponseFilter })" />
        <GSelect :model-value="modelValue.parameterized" label="包含参数" :options="triStateOptions"
          @update:model-value="update({ parameterized: $event as TriStateFilter })" />
        <GSelect :model-value="modelValue.urlParams" label="URL 参数" :options="triStateOptions"
          @update:model-value="update({ urlParams: $event as TriStateFilter })" />
        <GSelect :model-value="modelValue.bodyParams" label="Body 参数" :options="triStateOptions"
          @update:model-value="update({ bodyParams: $event as TriStateFilter })" />
      </div>
      <div class="range-grid">
        <label class="native-field"><span>开始时间</span><input :value="toDateTimeLocal(modelValue.timeRange?.start)"
          type="datetime-local" @input="updateDate('start', ($event.target as HTMLInputElement).value)" /></label>
        <label class="native-field"><span>结束时间</span><input :value="toDateTimeLocal(modelValue.timeRange?.end)"
          type="datetime-local" @input="updateDate('end', ($event.target as HTMLInputElement).value)" /></label>
        <div><span class="field-label">最小大小（字节）</span><GNumberInput :model-value="modelValue.sizeRange?.min"
          :min="0" :controls="false" placeholder="不限制" @update:model-value="updateSize('min', $event)" /></div>
        <div><span class="field-label">最大大小（字节）</span><GNumberInput :model-value="modelValue.sizeRange?.max"
          :min="0" :controls="false" placeholder="不限制" @update:model-value="updateSize('max', $event)" /></div>
      </div>
    </section>

    <section class="filter-section">
      <h4 class="section-title">MIME 与扩展名</h4>
      <div class="form-grid two-columns">
        <GSelect :model-value="modelValue.mimeSource" label="MIME 来源" :options="mimeSourceOptions"
          @update:model-value="update({ mimeSource: $event as MimeSource })" />
        <GInput :model-value="modelValue.customMime" label="自定义 MIME 包含" placeholder="json 或 image/"
          @update:model-value="update({ customMime: $event })" />
      </div>
      <div class="check-row" aria-label="MIME 类别">
        <GCheckbox v-for="[value, label] in mimeOptions" :key="value" :model-value="modelValue.mimeTypes.includes(value)"
          :label="label" size="small" @update:model-value="toggleValue('mimeTypes', value, $event)" />
      </div>
      <div class="form-grid two-columns">
        <GInput :model-value="modelValue.extensionShow.join(', ')" label="仅显示扩展名" placeholder="js, css, (none)"
          @update:model-value="updateList('extensionShow', $event)" />
        <GInput :model-value="modelValue.extensionHide.join(', ')" label="隐藏扩展名" placeholder="png, jpg, (none)"
          @update:model-value="updateList('extensionHide', $event)" />
      </div>
    </section>

    <section class="filter-section">
      <h4 class="section-title">备注、颜色与监听</h4>
      <div class="form-grid three-columns">
        <GSelect :model-value="modelValue.noteCondition" label="备注条件" :options="noteOptions"
          @update:model-value="update({ noteCondition: $event as FilterConfig['noteCondition'] })" />
        <GInput :model-value="modelValue.noteSearch" label="备注内容包含" placeholder="搜索备注"
          @update:model-value="update({ noteSearch: $event })" />
        <GInput :model-value="modelValue.listenerPorts" label="监听端口" placeholder="8888, 9000-9003, unknown"
          @update:model-value="update({ listenerPorts: $event })" />
      </div>
      <div class="color-filter-row" aria-label="颜色标记">
        <GCheckbox v-for="color in COLOR_MARK_OPTIONS" :key="color.value"
          :model-value="modelValue.colors.includes(color.value)" size="small"
          @update:model-value="toggleValue('colors', color.value, $event)">
          <span class="color-option-label">
            <span class="color-swatch" :class="{ 'color-swatch--empty': color.value === 'none' }"
              :style="{ backgroundColor: color.color }" aria-hidden="true"></span>
            {{ color.label }}
          </span>
        </GCheckbox>
      </div>
    </section>

    <section class="scope-card">
      <div class="scope-heading"><RiFocus3Line size="18" /><strong>Target Scope</strong></div>
      <GCheckbox :model-value="modelValue.inScopeOnly" label="仅显示 Target Scope 内的请求"
        @update:model-value="update({ inScopeOnly: $event })" />
      <p>{{ scopeSummary }}；范围包含与排除规则由「目标」模块统一维护，此处不重复编辑。</p>
      <GButton variant="toolbar" size="sm" @click="emit('open-target')">
        管理 Target Scope<template #icon><RiArrowRightLine size="14" /></template>
      </GButton>
    </section>
  </div>
</template>

<style scoped>
.metadata-form { @apply flex flex-col gap-4; }
.filter-section { @apply rounded-lg border border-gray-200 bg-white p-4; }
.section-title { @apply mb-3 text-sm font-semibold text-gray-800; }
.form-grid { @apply grid grid-cols-1 gap-3 md:grid-cols-2; }
.three-columns { @apply lg:grid-cols-3; }
.four-columns { @apply lg:grid-cols-4; }
.two-columns { @apply mb-3; }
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
