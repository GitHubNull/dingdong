<template>
  <div class="find-bar" :class="{ 'no-top-border': !topBorder }">
    <div class="gear-wrapper">
      <button
        class="bar-btn"
        :class="{ active: menuOpen }"
        @click="menuOpen = !menuOpen"
        :title="t('repeater.findBar.settings')"
        :aria-label="t('repeater.findBar.settings')"
      >
        <RiSettingsLine size="16" />
      </button>
      <template v-if="menuOpen">
        <div class="menu-backdrop" @mousedown="menuOpen = false"></div>
        <div class="gear-menu" @mousedown.stop>
          <label v-for="item in optionItems" :key="item.key" class="menu-check">
            <input
              type="checkbox"
              :checked="options[item.key]"
              @change="toggleOption(item.key, $event)"
            />
            <span>{{ item.label }}</span>
          </label>
          <template v-if="showFontSettings">
            <div class="menu-divider"></div>
            <button class="menu-item" @click="openFontSettings">
              <RiFontSize size="14" />
              {{ t('repeater.findBar.fontSettings') }}
            </button>
          </template>
        </div>
      </template>
    </div>

    <div class="search-box">
      <RiSearchLine size="14" class="search-icon" />
      <input
        :value="modelValue"
        :disabled="disabled"
        :placeholder="placeholder || t('repeater.findBar.placeholder')"
        class="search-input"
        @input="onInput"
        @keyup.enter="emit('next')"
      />
      <button
        v-if="modelValue"
        class="clear-btn"
        @click="clear"
        :title="t('repeater.findBar.clear')"
        :aria-label="t('repeater.findBar.clear')"
      >
        <RiCloseLine size="14" />
      </button>
    </div>

    <button
      class="bar-btn"
      :disabled="disabled || !resultCount"
      @click="emit('prev')"
      :title="t('repeater.findBar.prev')"
      :aria-label="t('repeater.findBar.prev')"
    >
      <RiArrowUpLine size="16" />
    </button>
    <button
      class="bar-btn"
      :disabled="disabled || !resultCount"
      @click="emit('next')"
      :title="t('repeater.findBar.next')"
      :aria-label="t('repeater.findBar.next')"
    >
      <RiArrowDownLine size="16" />
    </button>
    <span v-if="modelValue" class="match-count">
      {{ resultCount ? `${currentIndex + 1}/${resultCount}` : '0/0' }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref } from 'vue'

const { t } = useI18n()
import {
  RiSettingsLine, RiFontSize, RiSearchLine, RiCloseLine, RiArrowUpLine, RiArrowDownLine
} from '@remixicon/vue'

interface FindOptions {
  regex: boolean
  caseSensitive: boolean
  autoScroll: boolean
}

interface Props {
  modelValue: string
  options: FindOptions
  resultCount: number
  currentIndex: number
  disabled?: boolean
  showFontSettings?: boolean
  topBorder?: boolean
  placeholder?: string
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  showFontSettings: true,
  topBorder: true,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:options': [options: FindOptions]
  prev: []
  next: []
  'open-font-settings': []
}>()

const menuOpen = ref(false)

const optionItems: Array<{ key: keyof FindOptions; label: string }> = [
  { key: 'regex', label: t('repeater.findBar.regex') },
  { key: 'caseSensitive', label: t('repeater.findBar.caseSensitive') },
  { key: 'autoScroll', label: t('repeater.findBar.autoScroll') }
]

const onInput = (event: Event) => {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}

const toggleOption = (key: keyof FindOptions, event: Event) => {
  const checked = (event.target as HTMLInputElement).checked
  emit('update:options', { ...props.options, [key]: checked })
}

const clear = () => {
  emit('update:modelValue', '')
}

const openFontSettings = () => {
  menuOpen.value = false
  emit('open-font-settings')
}
</script>

<style scoped>
.find-bar {
  @apply flex items-center gap-2 px-3 py-1.5 border-t border-slate-200 bg-slate-50 flex-shrink-0;
}

.find-bar.no-top-border {
  @apply border-t-0;
}

.gear-wrapper {
  @apply relative flex-shrink-0;
}

.bar-btn {
  @apply w-8 h-8 flex items-center justify-center border border-gray-300 bg-white text-gray-600
         rounded transition-colors hover:text-gray-800 hover:border-gray-400 hover:bg-gray-100
         disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0;
}

.bar-btn.active {
  @apply text-blue-600 border-blue-400 bg-blue-50;
}

.menu-backdrop {
  @apply fixed inset-0 z-40;
}

.gear-menu {
  @apply absolute bottom-full left-0 mb-1 z-50 w-56 bg-white border border-gray-200 rounded-lg shadow-lg p-1;
}

.menu-check {
  @apply flex items-center gap-2 px-2 py-1.5 text-sm text-gray-700 rounded hover:bg-gray-50 cursor-pointer select-none;
}

.menu-check input {
  @apply accent-blue-600;
}

.menu-divider {
  @apply my-1 border-t border-gray-100;
}

.menu-item {
  @apply w-full flex items-center gap-2 px-2 py-1.5 text-sm text-gray-700 rounded hover:bg-gray-50;
}

.search-box {
  @apply relative flex-1 min-w-0;
}

.search-icon {
  @apply absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none;
}

.search-input {
  @apply w-full pl-8 pr-8 py-1.5 text-sm border border-gray-300 rounded-lg bg-white outline-none
         transition-colors focus:border-blue-500 focus:ring-1 focus:ring-blue-500
         disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed;
}

.clear-btn {
  @apply absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center
         rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100;
}

.match-count {
  @apply text-xs text-gray-500 min-w-[44px] text-right flex-shrink-0;
}
</style>
