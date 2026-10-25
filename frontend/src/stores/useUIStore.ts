/**
 * UI状态管理（使用Pinia）
 * 管理界面状态、布局、主题等
 */

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type {
  LayoutConfig,
  PanelState,
  Theme,
  Settings,
  Notification,
  TabItem
} from '../types/ui'

export const useUIStore = defineStore('ui', () => {
  // 状态
  const currentView = ref<'proxy-capture' | 'repeater' | 'settings'>('proxy-capture')
  const dragLocked = ref(false)
  const sidebarCollapsed = ref(false)
  const fullscreen = ref(false)
  
  // 布局状态
  const layout = ref<LayoutConfig>({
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
  })
  
  // 主题状态
  const currentTheme = ref<string>('light')
  const themes = ref<Record<string, Theme>>({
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
  })
  
  // 通知状态
  const notifications = ref<Notification[]>([])
  
  // 标签页状态
  const tabs = ref<TabItem[]>([
    {
      id: 'proxy-capture',
      title: '代理抓包',
      icon: 'fas fa-network-wired',
      closable: false,
      component: 'ProxyCaptureView'
    }
  ])
  const activeTabId = ref('proxy-capture')
  
  // 设置状态
  const settings = ref<Settings>({
    theme: 'light',
    fontSize: 14,
    fontFamily: 'JetBrains Mono, Consolas, monospace',
    layout: layout.value,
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
  })
  
  // 计算属性
  const activeTheme = computed(() => themes.value[currentTheme.value])
  
  const visibleNotifications = computed(() => 
    notifications.value.filter(n => !n.duration || 
      (Date.now() - n.timestamp.getTime()) < n.duration)
  )
  
  const activeTab = computed(() => 
    tabs.value.find(tab => tab.id === activeTabId.value)
  )
  
  // Actions
  const setCurrentView = (view: typeof currentView.value) => {
    currentView.value = view
  }
  
  const toggleDragLock = () => {
    dragLocked.value = !dragLocked.value
    layout.value.dragLocked = dragLocked.value
  }
  
  const setDragLock = (locked: boolean) => {
    dragLocked.value = locked
    layout.value.dragLocked = locked
  }
  
  const toggleSidebar = () => {
    sidebarCollapsed.value = !sidebarCollapsed.value
  }
  
  const toggleFullscreen = () => {
    fullscreen.value = !fullscreen.value
    
    if (fullscreen.value) {
      document.documentElement.requestFullscreen?.()
    } else {
      document.exitFullscreen?.()
    }
  }
  
  // 布局管理
  const updatePanelState = (panelId: string, updates: Partial<PanelState>) => {
    // 在所有区域中查找并更新面板
    Object.values(layout.value.regions).forEach(region => {
      const panel = region.find(p => p.id === panelId)
      if (panel) {
        Object.assign(panel, updates)
      }
    })
  }
  
  const movePanelToRegion = (panelId: string, fromRegion: string, toRegion: string, index?: number) => {
    const from = layout.value.regions[fromRegion as keyof typeof layout.value.regions]
    const to = layout.value.regions[toRegion as keyof typeof layout.value.regions]
    
    const panelIndex = from.findIndex(p => p.id === panelId)
    if (panelIndex !== -1) {
      const panel = from.splice(panelIndex, 1)[0]
      panel.position = toRegion as any
      
      if (index !== undefined) {
        to.splice(index, 0, panel)
      } else {
        to.push(panel)
      }
    }
  }
  
  const resetLayout = () => {
    layout.value = {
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
  
  // 主题管理
  const setTheme = (themeName: string) => {
    if (themes.value[themeName]) {
      currentTheme.value = themeName
      settings.value.theme = themeName
      applyTheme(themes.value[themeName])
    }
  }
  
  const addTheme = (theme: Theme) => {
    themes.value[theme.name.toLowerCase()] = theme
  }
  
  const applyTheme = (theme: Theme) => {
    const root = document.documentElement
    Object.entries(theme).forEach(([key, value]) => {
      if (key !== 'name') {
        root.style.setProperty(`--color-${key}`, value)
      }
    })
  }
  
  // 通知管理
  const addNotification = (notification: Omit<Notification, 'id' | 'timestamp'>) => {
    const newNotification: Notification = {
      ...notification,
      id: `notification-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date()
    }
    
    notifications.value.push(newNotification)
    
    // 自动移除过期通知
    if (newNotification.duration) {
      setTimeout(() => {
        removeNotification(newNotification.id)
      }, newNotification.duration)
    }
    
    return newNotification.id
  }
  
  const removeNotification = (id: string) => {
    const index = notifications.value.findIndex(n => n.id === id)
    if (index !== -1) {
      notifications.value.splice(index, 1)
    }
  }
  
  const clearNotifications = () => {
    notifications.value = []
  }
  
  // 快捷通知方法
  const showSuccess = (title: string, message: string, duration = 3000) => {
    return addNotification({ type: 'success', title, message, duration })
  }
  
  const showError = (title: string, message: string, duration = 5000) => {
    return addNotification({ type: 'error', title, message, duration })
  }
  
  const showWarning = (title: string, message: string, duration = 4000) => {
    return addNotification({ type: 'warning', title, message, duration })
  }
  
  const showInfo = (title: string, message: string, duration = 3000) => {
    return addNotification({ type: 'info', title, message, duration })
  }
  
  // 标签页管理
  const addTab = (tab: Omit<TabItem, 'id'>) => {
    const newTab: TabItem = {
      ...tab,
      id: `tab-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    }
    
    tabs.value.push(newTab)
    activeTabId.value = newTab.id
    
    return newTab.id
  }
  
  const removeTab = (tabId: string) => {
    const index = tabs.value.findIndex(t => t.id === tabId)
    if (index !== -1) {
      const tab = tabs.value[index]
      
      if (!tab.closable) return false
      
      tabs.value.splice(index, 1)
      
      // 如果移除的是当前活跃标签，切换到相邻标签
      if (activeTabId.value === tabId) {
        if (tabs.value.length > 0) {
          const newIndex = Math.min(index, tabs.value.length - 1)
          activeTabId.value = tabs.value[newIndex].id
        }
      }
      
      return true
    }
    
    return false
  }
  
  const setActiveTab = (tabId: string) => {
    if (tabs.value.find(t => t.id === tabId)) {
      activeTabId.value = tabId
    }
  }
  
  // 设置管理
  const updateSettings = (updates: Partial<Settings>) => {
    Object.assign(settings.value, updates)
    saveSettings()
  }
  
  const saveSettings = () => {
    try {
      localStorage.setItem('goditing-settings', JSON.stringify(settings.value))
    } catch (error) {
      console.warn('保存设置失败:', error)
    }
  }
  
  const loadSettings = () => {
    try {
      const saved = localStorage.getItem('goditing-settings')
      if (saved) {
        const parsedSettings = JSON.parse(saved)
        Object.assign(settings.value, parsedSettings)
        
        // 应用主题
        setTheme(settings.value.theme)
      }
    } catch (error) {
      console.warn('加载设置失败:', error)
    }
  }
  
  // 初始化时加载设置
  loadSettings()
  
  return {
    // State
    currentView,
    dragLocked,
    sidebarCollapsed,
    fullscreen,
    layout,
    currentTheme,
    themes,
    notifications,
    tabs,
    activeTabId,
    settings,
    
    // Getters
    activeTheme,
    visibleNotifications,
    activeTab,
    
    // Actions
    setCurrentView,
    toggleDragLock,
    setDragLock,
    toggleSidebar,
    toggleFullscreen,
    
    // Layout
    updatePanelState,
    movePanelToRegion,
    resetLayout,
    
    // Theme
    setTheme,
    addTheme,
    applyTheme,
    
    // Notifications
    addNotification,
    removeNotification,
    clearNotifications,
    showSuccess,
    showError,
    showWarning,
    showInfo,
    
    // Tabs
    addTab,
    removeTab,
    setActiveTab,
    
    // Settings
    updateSettings,
    saveSettings,
    loadSettings
  }
})