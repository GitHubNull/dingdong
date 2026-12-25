import { createApp } from 'vue'
import { createPinia } from 'pinia'
import router from './router'
import App from './App.vue'
import { i18n, setLocale, syncDocumentLocale } from './i18n'
import { DEFAULT_LOCALE, normalizeLocale } from './i18n/locale'
import { ipcApiService } from './services/api/ipcApiService'
import { applyLoadedCodeFont } from './stores/codeFont'
import { setSessionEntryVisible, setAuthzEntryVisible, setPipelineEntryVisible } from './stores/moduleVisibility'
import { applyDatetimeSettings } from './stores/datetimeFormat'
import { applyNativeContextMenu, installNativeContextMenuGuard } from './stores/nativeContextMenu'
import { repeaterEntry } from './stores/repeaterEntry'
import { onboardingStore } from './stores/onboarding'
import { startupAnimationStore } from './stores/startupAnimation'
import { startupSoundStore } from './stores/startupSound'
import {
  applyMethodHighlight,
  applyStatusCodeHighlight,
  applySyntaxHighlight
} from './stores/syntaxHighlight'
import { applyTheme, normalizeTheme } from './stores/theme'
import { applyToolbarAlignment } from './stores/toolbarAlignment'
import { applyTrafficMonitor } from './stores/trafficMonitor'

// 内置字体（Sarasa Mono SC）与 --font-mono/--font-sans 变量，须在 Tailwind 前加载
import './styles/fonts.css'
// Import Tailwind CSS - 修复样式问题
import './assets/styles/tailwind.css'
// 主题令牌须在 Tailwind 之后加载
import './styles/theme.css'
import './styles/theme-dark.css'

// 界面设置读取完成前即按默认（禁用）拦住 WebView 原生右键菜单
installNativeContextMenuGuard()

// Icon plugin removed - now using RemixIcon directly

console.log('🔧 Starting Vue app...')
console.log('🔧 User Agent:', navigator.userAgent)
console.log('🔧 Window location:', window.location.href)

// 全局错误处理
window.onerror = function(msg, url, line, col, error) {
  console.error('❌ Global Error:', msg)
  console.error('   URL:', url)
  console.error('   Line:', line, 'Col:', col)
  console.error('   Error:', error)
  return false
}

window.addEventListener('unhandledrejection', function(event) {
  console.error('❌ Unhandled Promise Rejection:', event.reason)
})

/** 界面语言与报文等宽字体唯一存于后端 config/ui.yaml，挂载前读取并应用。 */
async function loadUiBootstrap(): Promise<void> {
  try {
    const settings = await ipcApiService.getUiSettings()
    applyLoadedCodeFont(settings.codeFont)
    setSessionEntryVisible(settings.showSessionEntry)
    setAuthzEntryVisible(settings.showAuthzEntry)
    setPipelineEntryVisible(settings.showPipelineEntry)
    repeaterEntry.setAutoJumpAfterSend(settings.repeaterAutoJump ?? false)
    onboardingStore.configure(settings.onboardingCompleted)
    startupAnimationStore.configure(settings.startupAnimation)
    startupSoundStore.configure(settings.startupSound)
    applyTheme(normalizeTheme(settings.theme))
    applyToolbarAlignment(settings.toolbarAlignment)
    applySyntaxHighlight(settings.syntaxHighlight)
    applyMethodHighlight(settings.methodHighlight)
    applyStatusCodeHighlight(settings.statusCodeHighlight)
    applyTrafficMonitor(settings.trafficMonitor)
    applyNativeContextMenu(settings.nativeContextMenu)
    applyDatetimeSettings(settings.datetime)
    setLocale(settings.language)
  } catch (error) {
    console.warn('Failed to load UI settings, using defaults:', error)
    onboardingStore.markUnavailable()
    startupAnimationStore.configure({ enabled: false })
    startupSoundStore.configure({ enabled: false })
    setLocale(DEFAULT_LOCALE)
  }
}

function startApp(): void {
  try {
    const app = createApp(App)
    console.log('🔧 Vue app created')

    app.use(createPinia())
    console.log('🔧 Pinia installed')

    app.use(router)
    console.log('🔧 Router installed')

    app.use(i18n)
    syncDocumentLocale(normalizeLocale(i18n.global.locale.value))

    // 错误处理
    app.config.errorHandler = (err, _vm, info) => {
      console.error('❌ Vue Error:', err)
      console.error('   Info:', info)
    }

    console.log('🔧 Mounting Vue app...')
    app.mount('#app')
    console.log('🔧 Mount called')
  } catch (e) {
    console.error('❌ Failed to create/mount Vue app:', e)
    document.body.innerHTML = '<div style="padding: 20px; color: red;"><h1>' + i18n.global.t('app.startupFailed') + '</h1><pre>' + (e as Error).stack + '</pre></div>'
  }

  // Add debugging
  setTimeout(() => {
    const appElement = document.getElementById('app')
    if (appElement) {
      appElement.setAttribute('data-vue-mounted', 'true')
      console.log('✅ Vue app mounted successfully')
    } else {
      console.error('❌ #app element not found!')
    }
  }, 1000)
}

void loadUiBootstrap().finally(startApp)