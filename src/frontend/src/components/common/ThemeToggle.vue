<template>
  <div
    class="theme-toggle"
    role="group"
    :aria-label="t('layout.theme.group')"
    :title="t('layout.theme.group')"
  >
    <div class="toggle-group">
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        :class="['toggle-btn', { active: theme === option.value }]"
        :title="option.label"
        :aria-label="option.label"
        :aria-pressed="theme === option.value"
        @click="select(option.value)"
      >
        <component :is="option.icon" size="14" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiMoonLine, RiSunLine } from '@remixicon/vue'
import type { ThemeMode } from '@/services/api'
import { setTheme, theme } from '@/stores/theme'

const { t } = useI18n()

const options = computed<Array<{ value: ThemeMode; label: string; icon: typeof RiSunLine }>>(() => [
  { value: 'light', label: t('layout.theme.light'), icon: RiSunLine },
  { value: 'dark', label: t('layout.theme.dark'), icon: RiMoonLine }
])

const select = (mode: ThemeMode) => {
  void setTheme(mode)
}
</script>

<style scoped>
/* 与 ViewModeToggle compact 同款分段组（紧凑无标签） */
.theme-toggle {
  @apply inline-flex;
}

.toggle-group {
  @apply flex bg-white border border-gray-300 rounded-lg overflow-hidden shadow-sm p-0 gap-0 transition-all duration-200;
}

.toggle-group:hover {
  @apply border-gray-400;
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.15);
}

.toggle-btn {
  @apply flex items-center px-2 py-1.5 text-sm font-medium text-gray-600
         bg-transparent border-none rounded-none cursor-pointer transition-all duration-200
         hover:bg-gray-50 hover:text-gray-700;
}

.toggle-btn:not(:last-child) {
  @apply border-r border-gray-300;
}

.toggle-btn.active,
.toggle-btn.active:hover {
  color: rgb(var(--c-on-accent));
  background: linear-gradient(135deg, rgb(var(--c-blue-500)) 0%, rgb(var(--c-blue-800)) 100%);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.15), 0 1px 3px rgb(var(--c-blue-500) / 0.3);
}
</style>
