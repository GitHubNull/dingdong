/** 显示与语言页的日期时间格式草稿：跟随 settings 同步、脏判定、重置与保存补丁。 */

import { computed, ref, watch, type Ref } from 'vue'

import type { DatetimeFormatMode, DatetimeSettings, UiSettings } from '@/services/api'
import { DEFAULT_DATETIME_PATTERN } from '@/utils/datetime'

export function useDatetimeDraft(settings: Ref<UiSettings>) {
  const mode = ref<DatetimeFormatMode>('auto')
  const pattern = ref(DEFAULT_DATETIME_PATTERN)

  watch(
    settings,
    (value) => {
      mode.value = value.datetime?.mode === 'manual' ? 'manual' : 'auto'
      pattern.value = value.datetime?.pattern ?? DEFAULT_DATETIME_PATTERN
    },
    { immediate: true }
  )

  const dirty = computed(
    () =>
      mode.value !== (settings.value.datetime?.mode === 'manual' ? 'manual' : 'auto') ||
      pattern.value !== (settings.value.datetime?.pattern ?? DEFAULT_DATETIME_PATTERN)
  )

  function reset(): void {
    mode.value = settings.value.datetime?.mode === 'manual' ? 'manual' : 'auto'
    pattern.value = settings.value.datetime?.pattern ?? DEFAULT_DATETIME_PATTERN
  }

  function patch(): { datetime: DatetimeSettings } {
    return { datetime: { mode: mode.value, pattern: pattern.value } }
  }

  return { mode, pattern, dirty, reset, patch }
}
