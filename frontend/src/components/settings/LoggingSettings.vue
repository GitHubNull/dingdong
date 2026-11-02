<template>
  <div class="logging-settings">
    <section class="card">
      <header class="card-title">存储目标</header>
      <div class="row">
        <span class="row-label">记录到数据库</span>
        <span class="row-hint">录制开启时异步写入 SQLite（app_logs 表）；录制关闭期间的日志不会入库</span>
      </div>
      <div class="row">
        <span class="row-label">同时写入滚动文件（录制期间）</span>
        <GSwitch v-model="form.fileEnabled" size="small" />
      </div>
      <div v-if="form.fileEnabled" class="indent">
        <div class="field">
          <label class="field-label">日志目录</label>
          <GInput
            v-model="form.fileDir"
            size="sm"
            placeholder="绝对路径，如 /var/log/dingdong（启用文件时必填）"
          />
        </div>
        <div class="grid-2">
          <div class="field">
            <label class="field-label">文件名前缀</label>
            <GInput v-model="form.filePrefix" size="sm" placeholder="dingdong" />
          </div>
          <div class="field">
            <label class="field-label">文件名日期格式</label>
            <GInput v-model="form.fileDateFormat" size="sm" placeholder="%Y-%m-%d" />
          </div>
        </div>
        <div class="field">
          <label class="field-label">滚动方式</label>
          <GSelect v-model="form.fileRotation" size="small" :options="rotationSelectOptions" />
          <p class="field-hint">按天：dingdong-2026-11-02.log；按小时：dingdong-2026-11-02_08.log</p>
        </div>
      </div>
    </section>

    <section class="card">
      <header class="card-title">格式与上限</header>
      <div class="field">
        <label class="field-label">日志时间格式</label>
        <div class="flex items-center gap-2">
          <GSelect
            v-model="timeFormatPreset"
            size="small"
            class="flex-1"
            :options="presetSelectOptions"
          />
        </div>
        <GInput v-model="form.timeFormat" size="sm" class="mt-1.5" placeholder="%Y-%m-%d %H:%M:%S.%.5f" />
        <p class="field-hint">示例输出：{{ timeFormatExample }}（机器本地时区）</p>
      </div>
      <div class="field">
        <label class="field-label">数据库条数上限</label>
        <GNumberInput
          v-model="form.dbLimit"
          :min="1000"
          :max="10000000"
          :step="1000"
          size="small"
        />
        <p class="field-hint">超出上限后自动删除最旧日志，默认 640,000 条</p>
      </div>
    </section>

    <div class="actions">
      <GButton variant="primary" :loading="saving" :disabled="loading" @click="save">
        保存配置
      </GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GNumberInput from '@/components/ui/basic/GNumberInput.vue'
import GSelect from '@/components/ui/basic/GSelect.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import {
  ROTATION_OPTIONS,
  sampleTimeFormat,
  TIME_FORMAT_PRESETS,
  useLoggingSettings
} from './logging/useLoggingSettings'

const { loading, saving, form, save } = useLoggingSettings()

const rotationSelectOptions = ROTATION_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label
}))

const presetSelectOptions = [
  ...TIME_FORMAT_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })),
  { value: 'custom', label: '自定义格式' }
]

const CUSTOM = 'custom'

const timeFormatPreset = computed({
  get: () =>
    TIME_FORMAT_PRESETS.some((preset) => preset.value === form.timeFormat) ? form.timeFormat : CUSTOM,
  set: (value: string | number) => {
    if (value !== CUSTOM) form.timeFormat = String(value)
  }
})

const timeFormatExample = computed(() => sampleTimeFormat(form.timeFormat))
</script>

<style scoped>
.logging-settings {
  @apply max-w-[860px] mx-auto space-y-4 p-2;
}
.card {
  @apply bg-white border border-gray-200 rounded-lg p-3;
}
.card-title {
  @apply text-sm font-semibold text-gray-800 mb-2;
}
.row {
  @apply flex items-center gap-3 py-1.5;
}
.row-label {
  @apply w-28 shrink-0 text-xs font-medium text-gray-700;
}
.row-hint {
  @apply text-xs text-gray-400;
}
.indent {
  @apply mt-1 mb-1 pt-2 border-t border-dashed border-gray-100 space-y-2.5;
}
.grid-2 {
  @apply grid grid-cols-2 gap-2.5;
}
.field {
  @apply flex flex-col gap-1;
}
.field-label {
  @apply text-xs font-medium text-gray-700;
}
.field-hint {
  @apply text-xs text-gray-400;
}
.actions {
  @apply flex justify-end;
}
</style>
