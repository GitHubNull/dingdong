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
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GSelect from '@/components/ui/basic/GSelect.vue'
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

.form-help {
  @apply text-xs text-gray-500;
}
</style>
