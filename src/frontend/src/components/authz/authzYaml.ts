/**
 * 权限测试 YAML 导入导出共享辅助：文件读写、Base64 解码、错误消息。
 * 供 AuthzDedupTab / AuthzApiRulesTab 复用，避免重复实现。
 */

import { apiService } from '@/services/api'
import { filenameStamp } from '@/stores/datetimeFormat'

/** 在扩展名前插入本机时区时间戳（格式随全局日期时间设置）。 */
function stampName(defaultPath: string): string {
  const dot = defaultPath.lastIndexOf('.')
  if (dot <= 0) return `${defaultPath}-${filenameStamp()}`
  return `${defaultPath.slice(0, dot)}-${filenameStamp()}${defaultPath.slice(dot)}`
}

export function decodeBase64Text(base64: string): string {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

const YAML_FILTERS = [{ name: 'YAML', extensions: ['yaml', 'yml'] }]

/** 调后端导出 YAML 并弹保存对话框；返回是否落盘成功（取消返回 false）。 */
export async function exportYamlFile(exportFn: () => Promise<string>, defaultPath: string): Promise<boolean> {
  const yaml = await exportFn()
  const path = await apiService.saveBinaryFile(new TextEncoder().encode(yaml), {
    defaultPath: stampName(defaultPath),
    filters: YAML_FILTERS
  })
  return Boolean(path)
}

/** 弹打开对话框读取 YAML 文本；用户取消返回 null。 */
export async function readYamlFile(): Promise<string | null> {
  const path = await apiService.openFileDialog(YAML_FILTERS)
  if (!path) return null
  const base64 = await apiService.readTextFile(path)
  return decodeBase64Text(base64)
}
