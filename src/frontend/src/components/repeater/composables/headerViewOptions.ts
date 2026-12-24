/** 报文查看器 pretty 视图 Header 展示配置：时间本地化格式跟随全局日期时间设置。 */

import { computed, type ComputedRef } from 'vue'

import { effectivePattern } from '@/stores/datetimeFormat'

export function useHeaderViewOptions(): ComputedRef<{ dateFormat: string }> {
  return computed(() => ({ dateFormat: effectivePattern() }))
}
