<template>
  <div class="message-editor-settings">
    <div class="page-toolbar">
      <span class="scope-note">{{ t('settings.messagePage.scopeNote') }}</span>
      <div class="toolbar-actions">
        <GButton size="sm" variant="secondary" :disabled="!dirty || saving" @click="resetDraft">
          {{ t('settings.scope.undo') }}
        </GButton>
        <GButton size="sm" variant="primary" :loading="saving" :disabled="!dirty" @click="handleSave">
          {{ t('settings.scope.save') }}
        </GButton>
      </div>
    </div>

    <p v-if="loading" class="page-loading">{{ t('settings.page.loading') }}</p>

    <section v-else class="card">
      <div class="form-field">
        <span class="field-label">{{ t('common.font.family') }}</span>
        <GSelect :model-value="font.family" :options="fontFamilyOptions" @update:model-value="applyPatch({ family: String($event) })" />
      </div>

      <label class="form-field">
        <span class="field-label">{{ t('common.font.size', { value: font.size }) }}</span>
        <input
          class="font-range"
          type="range"
          :min="CODE_FONT_SIZE_MIN"
          :max="CODE_FONT_SIZE_MAX"
          step="1"
          :value="font.size"
          @input="applyPatch({ size: Number(($event.target as HTMLInputElement).value) })"
        />
      </label>

      <label class="form-field">
        <span class="field-label">{{ t('common.font.lineHeight', { value: font.lineHeight }) }}</span>
        <input
          class="font-range"
          type="range"
          :min="CODE_FONT_LINE_HEIGHT_MIN"
          :max="CODE_FONT_LINE_HEIGHT_MAX"
          step="0.1"
          :value="font.lineHeight"
          @input="applyPatch({ lineHeight: Number(($event.target as HTMLInputElement).value) })"
        />
      </label>

      <div class="form-field">
        <span class="field-label">{{ t('common.font.preview') }}</span>
        <div class="font-preview" :style="previewStyle">
          <div>GET /api/users HTTP/1.1</div>
          <div>Host: example.com</div>
          <div>Content-Type: application/json</div>
          <div>{ "name": "John Doe" }</div>
        </div>
      </div>

      <button type="button" class="reset-link" :disabled="saving" @click="resetDefaults">
        {{ t('settings.messagePage.resetDefaults') }}
      </button>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import {
  CODE_FONT_FAMILY_OPTIONS,
  CODE_FONT_LINE_HEIGHT_MAX,
  CODE_FONT_LINE_HEIGHT_MIN,
  CODE_FONT_SIZE_MAX,
  CODE_FONT_SIZE_MIN,
  DEFAULT_CODE_FONT,
  sanitizeCodeFont,
  type CodeFontSettings
} from '@/stores/codeFontModel'
import { useUiSettings } from './ui/useUiSettings'

const { t } = useI18n()
const { settings, loading, saving, save } = useUiSettings()

const font = ref<CodeFontSettings>({ ...DEFAULT_CODE_FONT })

watch(
  settings,
  (value) => {
    font.value = sanitizeCodeFont(value.codeFont)
  },
  { immediate: true }
)

const fontFamilyOptions = computed(() => [
  ...CODE_FONT_FAMILY_OPTIONS,
  { label: t('common.font.systemDefault'), value: 'monospace' }
])

const previewStyle = computed(() => ({
  fontFamily: font.value.family,
  fontSize: `${font.value.size}px`,
  lineHeight: String(font.value.lineHeight)
}))

const dirty = computed(
  () => JSON.stringify(font.value) !== JSON.stringify(sanitizeCodeFont(settings.value.codeFont))
)

function applyPatch(patch: Partial<CodeFontSettings>): void {
  font.value = sanitizeCodeFont({ ...font.value, ...patch })
}

function resetDefaults(): void {
  font.value = { ...DEFAULT_CODE_FONT }
}

function resetDraft(): void {
  font.value = sanitizeCodeFont(settings.value.codeFont)
}

async function handleSave(): Promise<void> {
  await save({ codeFont: font.value })
}
</script>

<style scoped>
.message-editor-settings {
  @apply flex flex-col gap-3;
}
.page-toolbar {
  @apply flex flex-wrap items-center justify-between gap-2;
}
.scope-note {
  @apply text-xs text-gray-500;
}
.toolbar-actions {
  @apply flex items-center gap-2;
}
.page-loading {
  @apply text-xs text-gray-500;
}
.card {
  @apply flex flex-col gap-4 rounded-lg border border-gray-200 bg-white px-4 py-4;
}
.form-field {
  @apply flex flex-col gap-1.5;
}
.field-label {
  @apply text-sm font-medium text-gray-700;
}
.field-hint {
  @apply text-xs text-gray-500;
}
.font-range {
  @apply w-full cursor-pointer accent-blue-600;
}
.font-preview {
  @apply overflow-x-auto whitespace-pre rounded border border-gray-200 bg-gray-50 p-3;
}
.reset-link {
  @apply self-start text-xs text-blue-600 hover:underline disabled:opacity-40;
}
</style>