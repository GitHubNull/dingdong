/** 显示与语言页的启动体验（启动动画 + 启动成功提示音）草稿：同步、脏判定、重置与保存补丁。 */

import { computed, ref, watch, type Ref } from 'vue'

import type {
  StartupAnimationSettings,
  StartupSoundSettings,
  UiSettings
} from '@/services/api'

export function useStartupExperienceDraft(settings: Ref<UiSettings>) {
  const animationEnabled = ref(true)
  const animationStyle = ref<StartupAnimationSettings['style']>('modern')
  const soundEnabled = ref(false)
  const soundPreset = ref<StartupSoundSettings['preset']>('moyeBell')

  const applyFrom = (value: UiSettings): void => {
    animationEnabled.value = value.startupAnimation?.enabled !== false
    animationStyle.value = value.startupAnimation?.style ?? 'modern'
    soundEnabled.value = value.startupSound.enabled
    soundPreset.value = value.startupSound.preset
  }

  watch(settings, applyFrom, { immediate: true })

  const dirty = computed(
    () =>
      animationEnabled.value !== (settings.value.startupAnimation?.enabled !== false) ||
      animationStyle.value !== (settings.value.startupAnimation?.style ?? 'modern') ||
      soundEnabled.value !== settings.value.startupSound.enabled ||
      soundPreset.value !== settings.value.startupSound.preset
  )

  function reset(): void {
    applyFrom(settings.value)
  }

  function patch(): { startupAnimation: StartupAnimationSettings; startupSound: StartupSoundSettings } {
    return {
      startupAnimation: { enabled: animationEnabled.value, style: animationStyle.value },
      startupSound: { enabled: soundEnabled.value, preset: soundPreset.value }
    }
  }

  return { animationEnabled, animationStyle, soundEnabled, soundPreset, dirty, reset, patch }
}
