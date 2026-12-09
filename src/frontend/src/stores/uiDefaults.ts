import { i18n } from '@/i18n'
import { DEFAULT_CODE_FONT_FAMILY } from './codeFontModel'
import type { LayoutConfig, Settings, TabItem } from '../types/ui'

/**
 * 默认布局。每次调用返回新的嵌套对象。
 */
export function createDefaultLayout(): LayoutConfig {
  return {
    regions: {
      top: [],
      bottom: [],
      left: [],
      right: [],
      center: []
    },
    dragLocked: false,
    defaultSizes: {
      topHeight: 60,
      bottomHeight: 200,
      leftWidth: 300,
      rightWidth: 300
    }
  }
}

/**
 * 默认标签页。
 */
export function createDefaultTabs(): TabItem[] {
  return [
    {
      id: 'proxy-capture',
      title: i18n.global.t('ui.tabs.proxyCapture'),
      icon: 'fas fa-network-wired',
      closable: false,
      component: 'ProxyCaptureView'
    }
  ]
}

/**
 * 默认设置。layout 使用调用方传入的当前布局引用，保持原有初始化语义。
 */
export function createDefaultSettings(layout: LayoutConfig): Settings {
  return {
    theme: 'light',
    fontSize: 14,
    fontFamily: DEFAULT_CODE_FONT_FAMILY,
    layout,
    keyBindings: [],
    proxy: {
      port: 8888,
      enableHTTPS: true,
      enableIntercept: false,
      autoScroll: true
    },
    ui: {
      showLineNumbers: true,
      wordWrap: false,
      autoFormat: true,
      highlightSyntax: true
    },
    filters: {
      defaultFilters: {
        search: '',
        method: '',
        host: '',
        statusCode: '',
        contentType: ''
      },
      saveFilters: true
    }
  }
}
