/**
 * 套接字路径配置 - 统一前后端使用的套接字路径
 * 
 * 与 Electron 时代已删除的 IPC 服务端（原 backend/internal/ipc/types.go）保持一致，
 * 保留仅供遗留适配器使用，Wails 运行时不会建立这些套接字。
 */

// Unix Domain Socket 路径
export const SOCKET_PATHS = {
  // Vue3应用使用的套接字路径
  VUE3: '/tmp/goditing-vue3.sock',
  
  // Electron主进程使用的套接字路径
  ELECTRON: '/tmp/goditing-electron.sock'
} as const

/**
 * 根据环境获取正确的套接字路径
 */
export function getSocketPath(environment: 'vue3-dev' | 'electron' | 'browser'): string {
  switch (environment) {
    case 'vue3-dev':
      return SOCKET_PATHS.VUE3
    case 'electron':
      return SOCKET_PATHS.ELECTRON
    default:
      throw new Error(`Unsupported environment for socket connection: ${environment}`)
  }
}

/**
 * 检查套接字路径是否有效
 */
export function isValidSocketPath(path: string): boolean {
  return Object.values(SOCKET_PATHS).includes(path as any)
}

/**
 * 获取所有支持的套接字路径
 */
export function getAllSocketPaths(): string[] {
  return Object.values(SOCKET_PATHS)
}