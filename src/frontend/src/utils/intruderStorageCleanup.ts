const INTRUDER_KEY_PREFIXES = ['dingdong_intruder_', 'goditing_intruder_']

/** Intruder 会话不持久化：启动时清理旧版本遗留的本机键。 */
export function clearIntruderSessionStorage(): void {
  try {
    const keys: string[] = []
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      if (key && INTRUDER_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        keys.push(key)
      }
    }
    for (const key of keys) {
      localStorage.removeItem(key)
    }
  } catch (error) {
    console.warn('Failed to clear intruder session storage:', error)
  }
}
