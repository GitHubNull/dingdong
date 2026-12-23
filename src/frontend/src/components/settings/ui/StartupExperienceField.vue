<template>
  <div class="startup-experience">
    <div class="form-field">
      <div class="switch-row">
        <span class="field-label">{{ t('settings.ui.startupAnimation') }}</span>
        <GSwitch
          :model-value="animationEnabled"
          size="small"
          data-testid="startup-animation-switch"
          @update:model-value="handleAnimationToggle"
        />
      </div>
      <span class="field-hint">{{ t('settings.ui.startupAnimationHelp') }}</span>
    </div>

    <div class="form-field">
      <span class="field-label">{{ t('settings.ui.startupAnimationStyle') }}</span>
      <div class="action-row">
        <GSelect
          :model-value="animationStyle"
          :options="animationStyleOptions"
          :disabled="!animationEnabled"
          @update:model-value="emit('update:animationStyle', $event as StartupAnimationStyle)"
        />
        <GButton
          size="sm"
          variant="toolbar"
          @click="previewAnimation"
        >
          {{ t('settings.ui.previewStartupAnimation') }}
        </GButton>
        <GButton
          size="sm"
          variant="toolbar"
          :loading="previewingChime"
          @click="previewCompleteChime"
        >
          {{ t('settings.ui.previewStartupCompleteSound') }}
        </GButton>
      </div>
      <span class="field-hint">{{ t('settings.ui.startupAnimationStyleHelp') }}</span>
    </div>

    <div class="form-field">
      <div class="switch-row">
        <span class="field-label">{{ t('settings.ui.startupSound') }}</span>
        <GSwitch
          :model-value="soundEnabled"
          size="small"
          data-testid="startup-sound-switch"
          @update:model-value="handleSoundToggle"
        />
      </div>
      <span class="field-hint">{{ t('settings.ui.startupSoundHelp') }}</span>
      <span class="field-hint field-hint--mutex">
        {{ t('settings.ui.startupMutualExclusiveHint') }}
      </span>
    </div>

    <div class="form-field">
      <span class="field-label">{{ t('settings.ui.startupSoundPreset') }}</span>
      <div class="sound-row">
        <GSelect
          :model-value="soundPreset"
          :options="soundOptions"
          :disabled="!soundEnabled"
          @update:model-value="emit('update:soundPreset', $event as StartupSoundPreset)"
        />
        <GButton
          size="sm"
          variant="toolbar"
          :loading="previewingSound"
          @click="previewStartupSound"
        >
          {{ t('settings.ui.previewStartupSound') }}
        </GButton>
      </div>
      <span class="field-hint">{{ t('settings.ui.startupSoundPresetHelp') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import { toast } from '@/composables/useToast'
import type { StartupAnimationStyle, StartupSoundPreset } from '@/services/api'
import { startupAnimationStore } from '@/stores/startupAnimation'
import { startupSoundStore } from '@/stores/startupSound'

const props = defineProps<{
  animationEnabled: boolean
  animationStyle: StartupAnimationStyle
  soundEnabled: boolean
  soundPreset: StartupSoundPreset
}>()

const emit = defineEmits<{
  'update:animationEnabled': [value: boolean]
  'update:animationStyle': [value: StartupAnimationStyle]
  'update:soundEnabled': [value: boolean]
  'update:soundPreset': [value: StartupSoundPreset]
}>()

const { t } = useI18n()
const previewingSound = ref(false)
const previewingChime = ref(false)

const animationStyleOptions = computed(() => [
  { value: 'modern', label: t('settings.ui.startupAnimationStyleModern') },
  { value: 'elegant', label: t('settings.ui.startupAnimationStyleElegant') },
  { value: 'playful', label: t('settings.ui.startupAnimationStylePlayful') }
])

const soundOptions = computed(() => [
  { value: 'moyeBell', label: t('settings.ui.startupSoundMoyeBell') },
  { value: 'clearDingdong', label: t('settings.ui.startupSoundClearDingdong') },
  { value: 'nightChime', label: t('settings.ui.startupSoundNightChime') }
])

function handleAnimationToggle(enabled: boolean): void {
  emit('update:animationEnabled', enabled)
  if (enabled && props.soundEnabled) {
    emit('update:soundEnabled', false)
  }
}

function handleSoundToggle(enabled: boolean): void {
  emit('update:soundEnabled', enabled)
  if (enabled && props.animationEnabled) {
    emit('update:animationEnabled', false)
  }
}

function previewAnimation(): void {
  startupAnimationStore.preview(props.animationStyle)
}

async function previewCompleteChime(): Promise<void> {
  previewingChime.value = true
  try {
    await startupAnimationStore.previewCompleteSound(props.animationStyle)
  } catch (error) {
    console.warn('Failed to preview startup animation complete sound:', error)
    toast.error(t('settings.ui.previewStartupCompleteSoundFailed'))
  } finally {
    previewingChime.value = false
  }
}

async function previewStartupSound(): Promise<void> {
  previewingSound.value = true
  try {
    await startupSoundStore.preview(props.soundPreset)
  } catch (error) {
    console.warn('Failed to preview startup sound:', error)
    toast.error(t('settings.ui.previewStartupSoundFailed'))
  } finally {
    previewingSound.value = false
  }
}
</script>

<style scoped>
.startup-experience {
  @apply flex flex-col gap-4 border-y border-gray-100 py-3;
}
.form-field {
  @apply flex flex-col gap-1.5;
}
.switch-row {
  @apply flex items-center justify-between gap-3;
}
.action-row {
  @apply grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-2;
}
.sound-row {
  @apply grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2;
}
.field-label {
  @apply text-sm font-medium text-gray-700;
}
.field-hint {
  @apply text-xs text-gray-500;
}
.field-hint--mutex {
  @apply text-amber-700;
}
</style>
