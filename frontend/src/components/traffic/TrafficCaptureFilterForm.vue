<template>
  <div class="capture-form">
    <p class="hint">
      捕获过滤器决定哪些新流量被记录进流量日志；留空表示不限制。所有已配置条件同时生效（AND）。
    </p>

    <div class="form-grid">
      <label class="field">
        <span>来源</span>
        <GSelect
          :model-value="filter.source"
          :options="sourceOptions"
          size="small"
          @update:model-value="update({ source: String($event) as CaptureFilter['source'] })"
        />
      </label>
      <label v-if="filter.source === 'plugin'" class="field">
        <span>插件名称</span>
        <GInput
          :model-value="filter.pluginName"
          size="sm"
          placeholder="留空匹配全部插件流量"
          @update:model-value="update({ pluginName: $event })"
        />
      </label>
      <label class="field">
        <span>状态码表达式</span>
        <GInput
          :model-value="filter.statusExpression"
          size="sm"
          placeholder="如 200-299, 404（留空不限）"
          @update:model-value="update({ statusExpression: $event })"
        />
      </label>
      <label class="field">
        <span>MIME 包含</span>
        <GInput
          :model-value="filter.mimeInclude"
          size="sm"
          placeholder="如 json、text/html"
          @update:model-value="update({ mimeInclude: $event })"
        />
      </label>
      <label class="field">
        <span>文件扩展名</span>
        <GInput
          :model-value="extensionText"
          size="sm"
          placeholder="如 js, png, (none)（留空不限）"
          @update:model-value="updateExtensions"
        />
      </label>
    </div>

    <div class="field">
      <span>方法（不选表示全部）</span>
      <div class="method-list">
        <GCheckbox
          v-for="method in methods"
          :key="method"
          :model-value="filter.methods.includes(method)"
          :label="method"
          size="small"
          @update:model-value="toggleMethod(method, $event)"
        />
      </div>
    </div>

    <div class="form-grid">
      <label class="field">
        <span>Host 包含</span>
        <GInput
          :model-value="filter.hostInclude"
          size="sm"
          placeholder="子串匹配，忽略大小写"
          @update:model-value="update({ hostInclude: $event })"
        />
      </label>
      <label class="field">
        <span>Host 排除</span>
        <GInput
          :model-value="filter.hostExclude"
          size="sm"
          placeholder="排除优先"
          @update:model-value="update({ hostExclude: $event })"
        />
      </label>
      <label class="field">
        <span>路径正则 包含</span>
        <GInput
          :model-value="filter.pathInclude"
          size="sm"
          placeholder="如 ^/api/（按 path?query 匹配）"
          @update:model-value="update({ pathInclude: $event })"
        />
      </label>
      <label class="field">
        <span>路径正则 排除</span>
        <GInput
          :model-value="filter.pathExclude"
          size="sm"
          placeholder="排除优先"
          @update:model-value="update({ pathExclude: $event })"
        />
      </label>
      <label class="field">
        <span>请求正文包含</span>
        <GInput
          :model-value="filter.requestBodyContains"
          size="sm"
          placeholder="解码后忽略大小写子串"
          @update:model-value="update({ requestBodyContains: $event })"
        />
      </label>
      <label class="field">
        <span>响应正文包含</span>
        <GInput
          :model-value="filter.responseBodyContains"
          size="sm"
          placeholder="解码后忽略大小写子串"
          @update:model-value="update({ responseBodyContains: $event })"
        />
      </label>
    </div>

    <div class="switch-list">
      <GCheckbox
        :model-value="filter.onlyWithParams"
        label="仅记录含参数的请求"
        size="small"
        @update:model-value="update({ onlyWithParams: $event })"
      />
      <GCheckbox
        :model-value="filter.onlyWithResponse"
        label="仅记录有响应的请求"
        size="small"
        @update:model-value="update({ onlyWithResponse: $event })"
      />
    </div>

    <p class="hint">
      状态码、MIME、正文搜索与“仅记录有响应”依赖响应阶段判定：请求先暂缓入列，响应到达并命中后才出现在流量日志。
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GSelect from '@/components/ui/basic/GSelect.vue'
import type { CaptureFilter } from '@/services/api'

const props = defineProps<{ filter: CaptureFilter }>()
const emit = defineEmits<{ 'update:filter': [filter: CaptureFilter] }>()

const methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS']
const sourceOptions = [
  { label: '全部来源', value: '' },
  { label: '仅代理（含 WebSocket 握手）', value: 'proxy' },
  { label: '仅重放', value: 'replay' },
  { label: '仅插件', value: 'plugin' }
]

const extensionText = computed(() => props.filter.extensions.join(', '))

function update(patch: Partial<CaptureFilter>): void {
  emit('update:filter', { ...props.filter, ...patch })
}

function toggleMethod(method: string, checked: boolean): void {
  const next = checked
    ? [...props.filter.methods, method]
    : props.filter.methods.filter((item) => item !== method)
  update({ methods: [...new Set(next)] })
}

function updateExtensions(value: string): void {
  const extensions = value.split(',').map((item) => item.trim()).filter(Boolean)
  update({ extensions })
}
</script>

<style scoped>
.capture-form {
  @apply space-y-3 text-sm;
}
.hint {
  @apply rounded bg-gray-50 px-3 py-2 text-xs leading-relaxed text-gray-600;
}
.form-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
}
@media (min-width: 640px) {
  .form-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.field {
  @apply flex flex-col gap-1;
}
.field > span {
  @apply text-xs font-medium text-gray-700;
}
.method-list {
  @apply flex flex-wrap items-center gap-x-4 gap-y-1;
}
.switch-list {
  @apply flex flex-wrap items-center gap-x-6 gap-y-2;
}
</style>
