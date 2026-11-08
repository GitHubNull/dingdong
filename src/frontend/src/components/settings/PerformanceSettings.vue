<template>
  <div class="performance-settings">
    <div class="settings-section">
      <h4 class="section-title">{{ t('settings.performance.title') }}</h4>
      <p class="text-gray-600">{{ t('settings.performance.placeholder') }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
// 占位符组件
</script>

<style scoped>
.performance-settings {
  @apply space-y-6;
}

.settings-section {
  @apply bg-white border border-gray-200 rounded-lg p-6;
}

.section-title {
  @apply text-lg font-semibold text-gray-800 mb-4;
}
</style>