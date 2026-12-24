/**
 * 全局日期时间格式运行时状态：镜像 config/ui.yaml 的 datetime 设置，
 * 为全站显示与导出文件名提供统一格式化入口（始终本机时区）。
 * mode=auto 时按系统地区自动选格式；manual 时固定使用用户模板。
 */

import { ref } from 'vue'

import type { DatetimeSettings } from '@/services/api/settingsTypes'
import {
  autoPatternForLocale,
  DEFAULT_DATETIME_PATTERN,
  dateSubpattern,
  formatByPattern,
  formatFilenameStamp,
  parseDateInput,
  systemLocale,
  timeSubpattern,
  validateDatetimePattern
} from '@/utils/datetime'

export type { DatetimeSettings }

const mode = ref<'auto' | 'manual'>('auto')
const pattern = ref(DEFAULT_DATETIME_PATTERN)

/** 应用后端下发的设置；缺字段或非法时回退默认（auto + 中国标准格式）。 */
export function applyDatetimeSettings(settings?: DatetimeSettings | null): void {
  if (!settings) {
    mode.value = 'auto'
    pattern.value = DEFAULT_DATETIME_PATTERN
    return
  }
  mode.value = settings.mode === 'manual' ? 'manual' : 'auto'
  pattern.value =
    typeof settings.pattern === 'string' && !validateDatetimePattern(settings.pattern)
      ? settings.pattern
      : DEFAULT_DATETIME_PATTERN
}

export function datetimeSettingsSnapshot(): DatetimeSettings {
  return { mode: mode.value, pattern: pattern.value }
}

export function effectivePattern(): string {
  return mode.value === 'manual' ? pattern.value : autoPatternForLocale(systemLocale())
}

export interface FormatDatetimeOptions {
  /** 无时区标记的朴素串按 UTC 解析（如 authz 结果 created_at）；默认按本地。 */
  naiveUtc?: boolean
  /** 解析失败时的回退文本；默认 '-'。 */
  fallback?: string
}

function render(
  input: Date | string | number | null | undefined,
  patternOverride: string,
  options?: FormatDatetimeOptions
): string {
  const date = parseDateInput(input, options?.naiveUtc)
  if (!date) return options?.fallback ?? '-'
  return formatByPattern(date, patternOverride)
}

/** 完整日期时间，如 2026-12-24 18:56:00（格式随设置）。 */
export function formatDateTime(
  input: Date | string | number | null | undefined,
  options?: FormatDatetimeOptions
): string {
  return render(input, effectivePattern(), options)
}

/** 完整日期时间 + 毫秒，如 2026-12-24 18:56:00.123；模板自带分数位时按模板。 */
export function formatDateTimeMs(
  input: Date | string | number | null | undefined,
  options?: FormatDatetimeOptions
): string {
  const date = parseDateInput(input, options?.naiveUtc)
  if (!date) return options?.fallback ?? '-'
  const patternNow = effectivePattern()
  if (/SSSS|SSS/.test(patternNow)) return formatByPattern(date, patternNow)
  return `${formatByPattern(date, patternNow)}.${String(date.getMilliseconds()).padStart(3, '0')}`
}

/** 仅时间，如 18:56:00（时分秒子模板随设置与地区）。 */
export function formatTimeOnly(
  input: Date | string | number | null | undefined,
  options?: FormatDatetimeOptions
): string {
  return render(input, timeSubpattern(effectivePattern()), options)
}

/** 仅日期，如 2026-12-24（日期子模板随设置与地区）。 */
export function formatDateOnly(
  input: Date | string | number | null | undefined,
  options?: FormatDatetimeOptions
): string {
  return render(input, dateSubpattern(effectivePattern()), options)
}

/** 文件名时间戳（本机时区、文件名安全），如 2026-12-24_18-56-00。 */
export function filenameStamp(date: Date = new Date()): string {
  return formatFilenameStamp(date, effectivePattern())
}

/** 统一导出默认文件名：<prefix>-<时间戳>.<扩展名>。 */
export function buildTimestampedFileName(prefix: string, extension: string, date?: Date): string {
  return `${prefix}-${filenameStamp(date)}.${extension}`
}
