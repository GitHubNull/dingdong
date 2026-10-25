/**
 * 环境检测器 - 检测当前运行环境 (纯IPC通信模式)
 * 
 * 职责：
 * - 检测是否运行在Electron环境
 * - 检测是否运行在Vue3开发环境
 * - 检测是否运行在Wails环境
 * - 提供IPC可用性检测
 * - 禁止HTTP/WebSocket通信，仅支持IPC
 */
export class EnvironmentDetector {
  /**
   * 检测是否运行在 Tauri 环境
   */
  static isTauri(): boolean {
    return !!(
      typeof window !== 'undefined' &&
      ((window as any).__TAURI_INTERNALS__ || (window as any).__TAURI__)
    )
  }

  /**
   * 检测是否运行在Wails环境
   */
  static isWails(): boolean {
    // Wails 在 window 对象上暴露 go 和 wails 属性
    const hasWailsGo = !!(
      typeof window !== 'undefined' && 
      (window as any).go
    )
    
    const hasWailsRuntime = !!(
      typeof window !== 'undefined' && 
      (window as any).wails
    )
    
    // Wails 环境检测：有 go 对象即可
    return hasWailsGo || hasWailsRuntime
  }

  /**
   * 检测是否运行在Electron环境 (增强版)
   */
  static isElectron(): boolean {
    // Tauri/Wails 环境不是 Electron
    if (this.isTauri() || this.isWails()) {
      return false
    }

    // 多重检查确保准确识别Electron环境
    const hasElectronProcess = !!(
      typeof process !== 'undefined' && 
      process.versions && 
      process.versions.electron
    )
    
    const hasElectronAPI = !!(
      typeof window !== 'undefined' && 
      (window as any).electronAPI
    )
    
    const hasGolangAPI = !!(
      typeof window !== 'undefined' && 
      (window as any).golangAPI
    )
    
    const hasElectronUserAgent = !!(
      typeof navigator !== 'undefined' && 
      navigator.userAgent && 
      navigator.userAgent.toLowerCase().includes('electron')
    )
    
    // 至少需要满足两个条件才认为是Electron环境
    const indicators = [hasElectronProcess, hasElectronAPI, hasGolangAPI, hasElectronUserAgent]
    const trueCount = indicators.filter(Boolean).length
    
    return trueCount >= 2
  }

  /**
   * 检测是否运行在浏览器环境
   */
  static isBrowser(): boolean {
    return !this.isTauri() && !this.isElectron() && !this.isWails() && typeof window !== 'undefined'
  }

  /**
   * 检测是否运行在Vue3开发环境（支持直接IPC连接）
   */
  static isVue3Development(): boolean {
    // 确保不是 Tauri/Electron/Wails 环境，且满足 Vue3 开发条件
    if (this.isTauri() || this.isElectron() || this.isWails()) {
      return false
    }
    
    const isViteDevServer = !!(
      typeof window !== 'undefined' && 
      window.location && 
      (window.location.port === '5173' || window.location.hostname === 'localhost')
    )
    
    const isDevelopmentMode = !!(
      typeof process !== 'undefined' && 
      process.env && 
      process.env.NODE_ENV === 'development'
    )
    
    const hasBrowserEnvironment = !!(
      typeof window !== 'undefined' && 
      typeof document !== 'undefined'
    )
    
    // Vue3开发环境需要满足：浏览器环境 + (Vite服务器 或 开发模式)
    return hasBrowserEnvironment && (isViteDevServer || isDevelopmentMode)
  }

  /**
   * 检测IPC APIs是否可用
   */
  static isIPCAvailable(): boolean {
    if (this.isTauri()) {
      return true
    }

    // Wails环境：检查window.go是否可用
    if (this.isWails()) {
      return !!(
        typeof window !== 'undefined' && 
        (window as any).go
      )
    }

    // Electron环境：检查preload脚本暴露的APIs
    if (this.isElectron()) {
      return !!(
        typeof window !== 'undefined' && 
        (window as any).electronAPI && 
        (window as any).golangAPI
      )
    }
    
    // Vue3开发环境：支持直接Unix套接字连接
    if (this.isVue3Development()) {
      return true // 假设Unix套接字可用
    }
    
    return false
  }

  /**
   * 获取当前环境类型
   */
  static getEnvironment(): 'tauri' | 'wails' | 'electron' | 'browser' | 'vue3-dev' | 'unknown' {
    if (this.isTauri()) {
      return 'tauri'
    } else if (this.isWails()) {
      return 'wails'
    } else if (this.isElectron()) {
      return 'electron'
    } else if (this.isVue3Development()) {
      return 'vue3-dev'
    } else if (this.isBrowser()) {
      return 'browser'
    } else {
      return 'unknown'
    }
  }

  /**
   * 获取环境信息详情
   */
  static getEnvironmentInfo(): {
    environment: string
    isTauri: boolean
    isWails: boolean
    isElectron: boolean
    isBrowser: boolean
    isIPCAvailable: boolean
    userAgent?: string
    electronVersion?: string
    nodeVersion?: string
  } {
    const environment = this.getEnvironment()
    const isTauri = this.isTauri()
    const isWails = this.isWails()
    const isElectron = this.isElectron()
    const isBrowser = this.isBrowser()
    const isIPCAvailable = this.isIPCAvailable()

    const info: any = {
      environment,
      isTauri,
      isWails,
      isElectron,
      isBrowser,
      isIPCAvailable
    }

    // 添加可用的环境信息
    if (typeof navigator !== 'undefined') {
      info.userAgent = navigator.userAgent
    }

    if (typeof process !== 'undefined' && process.versions) {
      info.electronVersion = process.versions.electron
      info.nodeVersion = process.versions.node
    }

    return info
  }

  /**
   * 安全检查：确保在正确环境中运行
   */
  static requireElectron(): void {
    if (!this.isElectron()) {
      throw new Error('This feature requires Electron environment')
    }
  }

  /**
   * 安全检查：确保IPC APIs可用
   */
  static requireIPC(): void {
    this.requireElectron()
    
    if (!this.isIPCAvailable()) {
      throw new Error('IPC APIs not available - make sure preload script is loaded')
    }
  }

  /**
   * 检测是否支持直接IPC连接（Unix套接字）
   */
  static isDirectIPCSupported(): boolean {
    // Vue3开发环境支持直接IPC连接
    return this.isVue3Development() || this.isElectron()
  }

  /**
   * 获取可用的通信方式 (纯IPC模式，禁用HTTP/WebSocket)
   */
  static getAvailableCommunicationMethods(): string[] {
    const methods: string[] = []

    if (this.isTauri()) {
      methods.push('tauri')
    }

    // 只支持IPC通信方式
    if (this.isElectron() && this.isIPCAvailable()) {
      methods.push('electron-ipc')
    }

    if (this.isVue3Development()) {
      methods.push('vue3-direct-ipc')
    }

    // 如果没有可用的IPC方法，抛出错误
    if (methods.length === 0) {
      throw new Error('无可用的IPC通信方式！当前环境不支持IPC连接，请检查环境配置。')
    }

    return methods
  }

  /**
   * 验证当前环境是否支持纯IPC通信
   */
  static validateIPCEnvironment(): void {
    const environment = this.getEnvironment()
    
    if (environment === 'browser') {
      throw new Error('普通浏览器环境不支持 IPC 通信！请使用 Tauri 桌面应用。')
    }
    
    if (environment === 'unknown') {
      throw new Error('未知环境！无法确定IPC通信方式。')
    }
    
    if (!this.isIPCAvailable()) {
      throw new Error(`${environment}环境中IPC不可用！请检查IPC配置。`)
    }
  }

  /**
   * 获取IPC通信诊断信息
   */
  static getIPCDiagnostics(): {
    environment: string
    isTauri: boolean
    isWails: boolean
    isElectron: boolean
    isVue3Dev: boolean
    isIPCAvailable: boolean
    availableMethods: string[]
    wailsAPIs: boolean
    electronAPIs: boolean
    golangAPIs: boolean
    errors: string[]
  } {
    const environment = this.getEnvironment()
    const isTauri = this.isTauri()
    const isWails = this.isWails()
    const isElectron = this.isElectron()
    const isVue3Dev = this.isVue3Development()
    const isIPCAvailable = this.isIPCAvailable()
    const errors: string[] = []
    
    let availableMethods: string[] = []
    try {
      availableMethods = this.getAvailableCommunicationMethods()
    } catch (error: any) {
      errors.push(error.message)
    }
    
    const wailsAPIs = !!(typeof window !== 'undefined' && (window as any).go)
    const electronAPIs = !!(typeof window !== 'undefined' && (window as any).electronAPI)
    const golangAPIs = !!(typeof window !== 'undefined' && (window as any).golangAPI)
    
    if (isWails && !wailsAPIs) {
      errors.push('Wails环境中缺少go API')
    }
    
    if (isElectron && !electronAPIs) {
      errors.push('Electron环境中缺少electronAPI')
    }
    
    if (isElectron && !golangAPIs) {
      errors.push('Electron环境中缺少golangAPI')
    }
    
    return {
      environment,
      isTauri,
      isWails,
      isElectron,
      isVue3Dev,
      isIPCAvailable,
      availableMethods,
      wailsAPIs,
      electronAPIs,
      golangAPIs,
      errors
    }
  }
}