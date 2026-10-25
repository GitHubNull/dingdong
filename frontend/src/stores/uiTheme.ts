import type { Theme } from '../types/ui'

/**
 * 内置主题定义。每次调用返回新的对象，避免不同 store 实例共享可变状态。
 */
export function createDefaultThemes(): Record<string, Theme> {
  return {
    light: {
      name: 'Light',
      primary: '#2563eb',
      secondary: '#64748b',
      background: '#ffffff',
      surface: '#f8fafc',
      text: '#1e293b',
      border: '#e2e8f0',
      success: '#059669',
      warning: '#d97706',
      error: '#dc2626',
      info: '#2563eb'
    },
    dark: {
      name: 'Dark',
      primary: '#3b82f6',
      secondary: '#94a3b8',
      background: '#0f172a',
      surface: '#1e293b',
      text: '#f1f5f9',
      border: '#334155',
      success: '#10b981',
      warning: '#f59e0b',
      error: '#ef4444',
      info: '#3b82f6'
    }
  }
}

/**
 * 把主题色写入文档根节点的 CSS 变量。
 */
export function applyThemeToDocument(theme: Theme): void {
  const root = document.documentElement
  Object.entries(theme).forEach(([key, value]) => {
    if (key !== 'name') {
      root.style.setProperty(`--color-${key}`, value)
    }
  })
}
