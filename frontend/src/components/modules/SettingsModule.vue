<template>
  <div class="settings-module">
    <!-- 使用BorderLayout布局设置模块 -->
    <BorderLayout
      :west-width="250"
      :hgap="4"
      :vgap="0"
      height="100%"
    >
      <!-- 左侧：设置分类菜单 -->
      <template #west>
        <div class="settings-menu-panel">
          <div class="menu-header">
            <h3 class="panel-title">
              <RiSettings3Line size="18" class="mr-2" />
              设置分类
            </h3>
          </div>
          
          <div class="menu-content">
            <div class="menu-group" v-for="group in settingsGroups" :key="group.name">
              <div class="group-title">{{ group.title }}</div>
              <div class="group-items">
                <button 
                  v-for="item in group.items"
                  :key="item.name"
                  class="menu-item"
                  :class="{ active: currentSetting === item.name }"
                  @click="selectSetting(item.name)"
                >
                  <component :is="getIconComponent(item.icon)" size="16" class="mr-2" />
                  <span>{{ item.title }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- 中间：设置内容区域 -->
      <template #center>
        <div class="settings-content-panel">
          <div class="panel-header">
            <h3 class="panel-title">
              <component :is="getIconComponent(currentSettingItem.icon)" size="18" class="mr-2" />
              {{ currentSettingTitle }}
            </h3>
            <div class="panel-actions">
              <button class="action-btn" @click="resetCurrentSettings">
                <RiArrowGoBackLine size="16" class="mr-1" />
                重置
              </button>
              <button class="action-btn primary" @click="saveSettings">
                <RiSaveLine size="16" class="mr-1" />
                保存设置
              </button>
            </div>
          </div>
          
          <div class="panel-content">
            <!-- 动态渲染设置内容 -->
            <component 
              :is="currentSettingComponent" 
              v-model="settings[currentSetting as keyof typeof settings]"
              @change="handleSettingChange"
            />
          </div>
        </div>
      </template>
    </BorderLayout>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, reactive, onMounted } from 'vue'
import BorderLayout from '@/components/layout/swing/BorderLayout.vue'
import ProxySettings from '@/components/settings/ProxySettings.vue'
import CertificateSettings from '@/components/settings/CertificateSettings.vue'
import UISettings from '@/components/settings/UISettings.vue'
import PerformanceSettings from '@/components/settings/PerformanceSettings.vue'
import { 
  RiSettings3Line, RiArrowLeftRightLine, RiShieldCheckLine, RiPaletteLine,
  RiSpeedLine, RiToolsLine, RiArrowGoBackLine, RiSaveLine
} from '@remixicon/vue'
import SecuritySettings from '@/components/settings/SecuritySettings.vue'
import AdvancedSettings from '@/components/settings/AdvancedSettings.vue'

// 设置分类接口
interface SettingGroup {
  name: string
  title: string
  items: SettingItem[]
}

interface SettingItem {
  name: string
  title: string
  icon: string
  component: string
}

// 当前选中的设置
const currentSetting = ref('proxy')

// 设置数据
const settings = reactive({
  proxy: {
    port: 8888,
    autoStart: false,
    enableHttps: true,
    logLevel: 'info',
    maxConnections: 1000,
    timeout: 30000
  },
  certificate: {
    autoInstall: true,
    rootCAPath: '',
    certPath: '',
    keyPath: '',
    organization: 'DingDong Proxy',
    country: 'CN'
  },
  ui: {
    theme: 'light',
    language: 'zh-CN',
    fontSize: 14,
    showLineNumbers: true,
    enableSyntaxHighlight: true,
    autoSaveLayout: true
  },
  performance: {
    maxRequests: 10000,
    enableCache: true,
    cacheSize: 100,
    enableCompression: true,
    workerThreads: 4
  },
  security: {
    enableAuth: false,
    username: '',
    password: '',
    allowedHosts: [],
    blockedHosts: [],
    enableRateLimit: false,
    rateLimit: 100
  },
  advanced: {
    enableDebugMode: false,
    logToFile: true,
    logFilePath: '',
    enableMetrics: true,
    metricsPort: 9090,
    customHeaders: []
  }
})

// 设置分组配置
const settingsGroups = computed<SettingGroup[]>(() => [
  {
    name: 'basic',
    title: '基础设置',
    items: [
      { name: 'proxy', title: '代理设置', icon: 'fas fa-exchange-alt', component: 'ProxySettings' },
      { name: 'certificate', title: '证书管理', icon: 'fas fa-certificate', component: 'CertificateSettings' },
      { name: 'ui', title: '界面设置', icon: 'fas fa-palette', component: 'UISettings' }
    ]
  },
  {
    name: 'advanced',
    title: '高级设置',
    items: [
      { name: 'performance', title: '性能优化', icon: 'fas fa-tachometer-alt', component: 'PerformanceSettings' },
      { name: 'security', title: '安全设置', icon: 'fas fa-shield-alt', component: 'SecuritySettings' },
      { name: 'advanced', title: '高级选项', icon: 'fas fa-cogs', component: 'AdvancedSettings' }
    ]
  }
])

// 图标组件映射
const iconComponents = {
  'fas fa-exchange-alt': RiArrowLeftRightLine,
  'fas fa-certificate': RiShieldCheckLine,
  'fas fa-palette': RiPaletteLine,
  'fas fa-tachometer-alt': RiSpeedLine,
  'fas fa-shield-alt': RiShieldCheckLine,
  'fas fa-cogs': RiToolsLine,
  'fas fa-cog': RiSettings3Line
}

const getIconComponent = (iconName: string) => {
  return iconComponents[iconName as keyof typeof iconComponents] || RiSettings3Line
}

// 计算属性
const currentSettingItem = computed(() => {
  for (const group of settingsGroups.value) {
    const item = group.items.find(item => item.name === currentSetting.value)
    if (item) return item
  }
  return settingsGroups.value[0].items[0]
})

const currentSettingTitle = computed(() => currentSettingItem.value.title)

// 组件名字符串 → 导入的组件对象（:is 直接给字符串无法解析 script setup 导入的组件）
const settingsComponents = {
  ProxySettings,
  CertificateSettings,
  UISettings,
  PerformanceSettings,
  SecuritySettings,
  AdvancedSettings,
}
const currentSettingComponent = computed(() =>
  settingsComponents[currentSettingItem.value.component as keyof typeof settingsComponents] || ProxySettings
)

// 方法
const selectSetting = (settingName: string) => {
  currentSetting.value = settingName
  console.log('切换到设置:', settingName)
}

const handleSettingChange = (...args: unknown[]) => {
  const [key, value] = args
  console.log('设置变更:', key, value)
  // 这里可以实时保存设置或标记为已修改
}

const resetCurrentSettings = () => {
  if (!confirm('确定要重置当前设置吗？此操作无法撤销。')) return
  
  console.log('重置设置:', currentSetting.value)
  // 重置到默认值
  loadDefaultSettings(currentSetting.value)
}

const saveSettings = async () => {
  try {
    console.log('保存设置:', settings)
    
    // 保存到localStorage
    localStorage.setItem('goditing_settings', JSON.stringify(settings))
    
    // 如果需要，也可以保存到后端
    // await apiService.saveSettings(settings)
    
    alert('设置保存成功!')
  } catch (error) {
    console.error('保存设置失败:', error)
    alert('保存设置失败: ' + (error as Error).message)
  }
}

const loadDefaultSettings = (settingName: string) => {
  const defaults = {
    proxy: {
      port: 8888,
      autoStart: false,
      enableHttps: true,
      logLevel: 'info',
      maxConnections: 1000,
      timeout: 30000
    },
    certificate: {
      autoInstall: true,
      rootCAPath: '',
      certPath: '',
      keyPath: '',
      organization: 'DingDong Proxy',
      country: 'CN'
    },
    ui: {
      theme: 'light',
      language: 'zh-CN',
      fontSize: 14,
      showLineNumbers: true,
      enableSyntaxHighlight: true,
      autoSaveLayout: true
    },
    performance: {
      maxRequests: 10000,
      enableCache: true,
      cacheSize: 100,
      enableCompression: true,
      workerThreads: 4
    },
    security: {
      enableAuth: false,
      username: '',
      password: '',
      allowedHosts: [],
      blockedHosts: [],
      enableRateLimit: false,
      rateLimit: 100
    },
    advanced: {
      enableDebugMode: false,
      logToFile: true,
      logFilePath: '',
      enableMetrics: true,
      metricsPort: 9090,
      customHeaders: []
    }
  }
  
  if (defaults[settingName as keyof typeof defaults]) {
    Object.assign(settings[settingName as keyof typeof settings], defaults[settingName as keyof typeof defaults])
  }
}

const loadSettings = () => {
  try {
    const stored = localStorage.getItem('goditing_settings')
    if (stored) {
      const storedSettings = JSON.parse(stored)
      Object.assign(settings, storedSettings)
      console.log('设置已从本地存储恢复')
    }
  } catch (error) {
    console.warn('恢复设置失败:', error)
  }
}

// 生命周期
onMounted(() => {
  console.log('设置模块初始化')
  loadSettings()
})
</script>

<style scoped>
.settings-module {
  @apply h-full w-full bg-gray-50;
}

.settings-menu-panel,
.settings-content-panel {
  @apply h-full bg-white border border-gray-200 rounded-lg overflow-hidden;
}

.menu-header,
.panel-header {
  @apply flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-200;
}

.panel-title {
  @apply text-sm font-semibold text-gray-700 flex items-center;
}

.panel-actions {
  @apply flex items-center gap-2;
}

.action-btn {
  @apply px-3 py-1 text-xs text-gray-600 bg-white border border-gray-200 rounded
         hover:text-gray-900 hover:border-gray-300 transition-colors;
}

.action-btn.primary {
  @apply bg-blue-600 text-white border-blue-600 hover:bg-blue-700 hover:border-blue-700;
}

.menu-content {
  @apply p-4 overflow-y-auto;
}

.menu-group {
  @apply mb-6;
}

.group-title {
  @apply text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2;
}

.group-items {
  @apply space-y-1;
}

.menu-item {
  @apply w-full flex items-center px-3 py-2 text-sm text-gray-700 
         bg-transparent rounded hover:bg-gray-50 transition-colors text-left;
}

.menu-item.active {
  @apply text-blue-600 bg-blue-50;
}

.panel-content {
  @apply flex-1 p-6 overflow-y-auto;
}
</style>