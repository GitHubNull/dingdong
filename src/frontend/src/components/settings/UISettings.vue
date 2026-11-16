<template>
  <div class="ui-settings">
    <div class="settings-section">
      <h4 class="section-title">{{ t('settings.ui.title') }}</h4>
      <div class="form-item">
        <GSelect
          v-model="localSettings.language"
          :label="t('settings.ui.language')"
          :options="languageOptions"
          @change="emitChange"
        />
        <p class="form-help">{{ t('settings.ui.languageHelp') }}</p>
      </div>
    </div>

    <div class="settings-section">
      <h4 class="section-title">{{ t('common.font.title') }}</h4>
      <div class="space-y-4">
        <div class="form-item">
          <GSelect
            :model-value="codeFontSettings.family"
            :label="t('common.font.family')"
            :options="fontFamilyOptions"
            @update:model-value="handleFamilyChange"
          />
        </div>
        <div class="form-item">
          <label class="form-label">
            {{ t('common.font.size', { value: codeFontSettings.size }) }}
          </label>
          <input
            class="font-range"
            type="range"
            min="10"
            max="24"
            step="1"
            :value="codeFontSettings.size"
            @input="handleSizeInput"
          />
        </div>
        <div class="form-item">
          <label class="form-label">
            {{ t('common.font.lineHeight', { value: codeFontSettings.lineHeight }) }}
          </label>
          <input
            class="font-range"
            type="range"
            min="1"
            max="2"
            step="0.1"
            :value="codeFontSettings.lineHeight"
            @input="handleLineHeightInput"
          />
        </div>
        <div class="form-item">
          <label class="form-label">{{ t('common.font.preview') }}</label>
          <div class="font-preview" :style="previewStyle">
            <div>GET /api/users HTTP/1.1</div>
            <div>Host: example.com</div>
            <div>Content-Type: application/json</div>
            <div>{ "name": "John Doe" }</div>
          </div>
        </div>
        <p class="form-help">{{ t('settings.ui.fontHelp') }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GSelect from '@/components/ui/basic/GSelect.vue'
import { codeFontSettings, setCodeFont } from '@/stores/codeFont'
import { CODE_FONT_FAMILY_OPTIONS } from '@/stores/codeFontModel'
import type { UISettingsData } from '../modules/settingsConfig'

const props = defineProps<{ modelValue: UISettingsData }>()
const emit = defineEmits<{
  'update:modelValue': [value: UISettingsData]
  change: [key: string, value: UISettingsData]
}>()

const { t } = useI18n()
const localSettings = ref<UISettingsData>({ ...props.modelValue })
const languageOptions = computed(() => [
  { value: 'zh-CN', label: t('settings.ui.zhCN') },
  { value: 'en-US', label: t('settings.ui.enUS') }
])

const fontFamilyOptions = computed(() => [
  ...CODE_FONT_FAMILY_OPTIONS,
  { label: t('common.font.systemDefault'), value: 'monospace' }
])

const previewStyle = computed(() => ({
  fontFamily: codeFontSettings.family,
  fontSize: `${codeFontSettings.size}px`,
  lineHeight: String(codeFontSettings.lineHeight)
}))

const handleFamilyChange = (value: string | number) => {
  setCodeFont({ family: String(value) })
}

const handleSizeInput = (event: Event) => {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value)) setCodeFont({ size: value })
}

const handleLineHeightInput = (event: Event) => {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value)) setCodeFont({ lineHeight: value })
}

const isSameSettings = (a: UISettingsData, b: UISettingsData): boolean =>
  JSON.stringify(a) === JSON.stringify(b)

watch(() => props.modelValue, (newValue) => {
  if (!isSameSettings(newValue, localSettings.value)) {
    localSettings.value = { ...newValue }
  }
}, { deep: true })

watch(localSettings, (newValue) => {
  if (!isSameSettings(newValue, props.modelValue)) {
    emit('update:modelValue', { ...newValue })
  }
}, { deep: true })

const emitChange = () => {
  emit('change', 'ui', localSettings.value)
}
</script>

<style scoped>
.ui-settings {
  @apply space-y-6;
}

.settings-section {
  @apply bg-white border border-gray-200 rounded-lg p-6;
}

.section-title {
  @apply text-lg font-semibold text-gray-800 mb-4;
}

.form-item {
  @apply space-y-2;
}

.form-label {
  @apply block text-sm font-medium text-gray-700;
}

.font-range {
  @apply w-full accent-blue-600 cursor-pointer;
}

.font-preview {
  @apply p-3 bg-gray-50 border border-gray-200 rounded overflow-x-auto whitespace-pre;
}

.form-help {
  @apply text-xs text-gray-500;
}
</style>
