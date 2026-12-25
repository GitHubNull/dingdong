<template>
  <div class="capture-form">
    <p class="hint">
      {{ t('traffic.captureForm.intro') }}
    </p>

    <div class="form-grid">
      <label class="field">
        <span>{{ t('traffic.captureForm.source') }}</span>
        <GSelect
          :model-value="filter.source"
          :options="sourceOptions"
          size="small"
          @update:model-value="update({ source: String($event) as CaptureFilter['source'] })"
        />
      </label>
      <label v-if="filter.source === 'plugin'" class="field">
        <span>{{ t('traffic.captureForm.pluginName') }}</span>
        <GInput
          :model-value="filter.pluginName"
          size="sm"
          :placeholder="t('traffic.captureForm.pluginNamePlaceholder')"
          @update:model-value="update({ pluginName: $event })"
        />
      </label>
      <label class="field">
        <span>{{ t('traffic.captureForm.statusExpr') }}</span>
        <GInput
          :model-value="filter.statusExpression"
          size="sm"
          :placeholder="t('traffic.captureForm.statusPlaceholder')"
          @update:model-value="update({ statusExpression: $event })"
        />
      </label>
      <label class="field">
        <span>{{ t('traffic.captureForm.mime') }}</span>
        <GInput
          :model-value="filter.mimeInclude"
          size="sm"
          :placeholder="t('traffic.captureForm.mimePlaceholder')"
          @update:model-value="update({ mimeInclude: $event })"
        />
      </label>
      <label class="field">
        <span>{{ t('traffic.captureForm.ext') }}</span>
        <GInput
          :model-value="extensionText"
          size="sm"
          :placeholder="t('traffic.captureForm.extPlaceholder')"
          @update:model-value="updateExtensions"
        />
      </label>
    </div>

    <div class="field">
      <span>{{ t('traffic.captureForm.method') }}</span>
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
        <span>{{ t('traffic.captureForm.hostInclude') }}</span>
        <GInput
          :model-value="filter.hostInclude"
          size="sm"
          :placeholder="t('traffic.captureForm.hostIncludePlaceholder')"
          @update:model-value="update({ hostInclude: $event })"
        />
      </label>
      <label class="field">
        <span>{{ t('traffic.captureForm.hostExclude') }}</span>
        <GInput
          :model-value="filter.hostExclude"
          size="sm"
          :placeholder="t('traffic.captureForm.excludePriority')"
          @update:model-value="update({ hostExclude: $event })"
        />
      </label>
      <label class="field">
        <span>{{ t('traffic.captureForm.pathInclude') }}</span>
        <GInput
          :model-value="filter.pathInclude"
          size="sm"
          :placeholder="t('traffic.captureForm.pathIncludePlaceholder')"
          @update:model-value="update({ pathInclude: $event })"
        />
      </label>
      <label class="field">
        <span>{{ t('traffic.captureForm.pathExclude') }}</span>
        <GInput
          :model-value="filter.pathExclude"
          size="sm"
          :placeholder="t('traffic.captureForm.excludePriority')"
          @update:model-value="update({ pathExclude: $event })"
        />
      </label>
      <label class="field">
        <span>{{ t('traffic.captureForm.reqBody') }}</span>
        <GInput
          :model-value="filter.requestBodyContains"
          size="sm"
          :placeholder="t('traffic.captureForm.bodyPlaceholder')"
          @update:model-value="update({ requestBodyContains: $event })"
        />
      </label>
      <label class="field">
        <span>{{ t('traffic.captureForm.respBody') }}</span>
        <GInput
          :model-value="filter.responseBodyContains"
          size="sm"
          :placeholder="t('traffic.captureForm.bodyPlaceholder')"
          @update:model-value="update({ responseBodyContains: $event })"
        />
      </label>
    </div>

    <div class="switch-list">
      <GCheckbox
        :model-value="filter.onlyWithParams"
        :label="t('traffic.captureForm.onlyWithParams')"
        size="small"
        @update:model-value="update({ onlyWithParams: $event })"
      />
      <GCheckbox
        :model-value="filter.onlyWithResponse"
        :label="t('traffic.captureForm.onlyWithResponse')"
        size="small"
        @update:model-value="update({ onlyWithResponse: $event })"
      />
    </div>

    <p class="hint">
      {{ t('traffic.captureForm.pendingHint') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import type { CaptureFilter } from '@/services/api'

const { t } = useI18n()

const props = defineProps<{ filter: CaptureFilter }>()
const emit = defineEmits<{ 'update:filter': [filter: CaptureFilter] }>()

const methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS']
const sourceOptions = computed(() => [
  { label: t('traffic.captureForm.allSources'), value: '' },
  { label: t('traffic.captureForm.srcProxy'), value: 'proxy' },
  { label: t('traffic.captureForm.srcReplay'), value: 'replay' },
  { label: t('traffic.captureForm.srcPlugin'), value: 'plugin' }
])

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
