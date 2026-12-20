/**
 * 设置包导入成功后的前端刷新：重读后端各层配置并应用到运行时，
 * 使语言、字体、快捷键、代理监听以及各模块面板立即使用新值。
 */

import { setLocale } from '@/i18n'
import { ipcApiService } from '@/services/api/ipcApiService'
import { applyLoadedCodeFont } from '@/stores/codeFont'
import { setSessionEntryVisible } from '@/stores/moduleVisibility'
import { mockStore } from '@/stores/mock'
import { proxyStore } from '@/stores/proxy'
import { scopeStore } from '@/stores/scope'
import { shortcutsStore } from '@/stores/shortcuts'
import { startupSoundStore } from '@/stores/startupSound'
import {
  applyMethodHighlight,
  applyStatusCodeHighlight,
  applySyntaxHighlight
} from '@/stores/syntaxHighlight'
import { trafficStore } from '@/stores/traffic'
import { applyTrafficMonitor } from '@/stores/trafficMonitor'
import { notifyScopedSettingsChanged } from '@/utils/settingsEvents'

export async function refreshAfterSettingsImport(): Promise<void> {
  await Promise.allSettled([
    ipcApiService.getUiSettings().then((ui) => {
      setLocale(ui.language)
      applyLoadedCodeFont(ui.codeFont)
      setSessionEntryVisible(ui.showSessionEntry)
      startupSoundStore.configure(ui.startupSound)
      applySyntaxHighlight(ui.syntaxHighlight)
      applyMethodHighlight(ui.methodHighlight)
      applyStatusCodeHighlight(ui.statusCodeHighlight)
      applyTrafficMonitor(ui.trafficMonitor)
    }),
    shortcutsStore.reloadFromBackend(),
    scopeStore.reload(),
    ipcApiService.getTrafficConfig().then((config) => trafficStore.syncConfig(config)),
    mockStore.load(),
    proxyStore.loadConfig(),
    proxyStore.refresh()
  ])
  notifyScopedSettingsChanged('intercept')
  notifyScopedSettingsChanged('proxyAuto')
  notifyScopedSettingsChanged('traffic')
  notifyScopedSettingsChanged('mock')
  notifyScopedSettingsChanged('scope')
}