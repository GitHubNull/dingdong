import { createApp } from 'vue'
import { createPinia } from 'pinia'
import router from './router'
import App from './App.vue'
import { tauriApi } from './services/api/tauriApi'
import { migrateLegacyStorage } from './utils/legacyStorage'

// Import Tailwind CSS - 修复样式问题
import './assets/styles/tailwind.css'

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

// 先注册 Tauri 事件监听，再挂载 Vue 应用
migrateLegacyStorage()
void tauriApi.initialize()

try {
  const app = createApp(App)
  console.log('🔧 Vue app created')

  app.use(createPinia())
  console.log('🔧 Pinia installed')

  app.use(router)
  console.log('🔧 Router installed')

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
  document.body.innerHTML = '<div style="padding: 20px; color: red;"><h1>应用启动失败</h1><pre>' + (e as Error).stack + '</pre></div>'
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