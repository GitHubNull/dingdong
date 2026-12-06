/** 启动提示音的运行时设置、每会话一次自动播放和试听入口。 */

import { reactive } from 'vue'

import type { StartupSoundSettings } from '@/services/api/settingsTypes'
import {
  playStartupSound,
  type StartupSoundPlayback,
  type StartupSoundPreset
} from '@/services/audio/startupSound'

/** 自动播放尝试标记的版本化 sessionStorage key。 */
export const STARTUP_SOUND_ATTEMPT_KEY = 'dingdong.startup-sound-attempted.v1'

const DEFAULT_SETTINGS: StartupSoundSettings = { enabled: true, preset: 'moyeBell' }

const settings = reactive<StartupSoundSettings>({ ...DEFAULT_SETTINGS })

/** sessionStorage 不可用时的模块级退化守卫。 */
let fallbackAttempted = false
/** 自动播放并发锁（进行中非空）。 */
let autoPlayLock: Promise<void> | null = null
/** 当前播放句柄（自动播放或预览）。 */
let current: StartupSoundPlayback | null = null
/** 代际令牌：stop()/新播放使尚未完成赋值的先前播放失效。 */
let playToken = 0

/** 写尝试标记；返回是否首次尝试。存储不可用时退化为模块级守卫。 */
function markAttempted(): boolean {
  try {
    const storage = window.sessionStorage
    if (storage.getItem(STARTUP_SOUND_ATTEMPT_KEY) !== null) return false
    storage.setItem(STARTUP_SOUND_ATTEMPT_KEY, '1')
    return true
  } catch {
    if (fallbackAttempted) return false
    fallbackAttempted = true
    return true
  }
}

/** 应用持久化后的运行时设置。 */
function configure(next: Partial<StartupSoundSettings>): void {
  if (next.enabled !== undefined) settings.enabled = next.enabled
  if (next.preset !== undefined) settings.preset = next.preset
}

/** 停止当前播放（若有），并令未完成赋值的先前播放失效。 */
function stop(): void {
  playToken += 1
  current?.stop()
  current = null
}

/** 跟踪句柄直到完成；若已被取代则立即停止该句柄，保证不叠音。 */
function track(handle: StartupSoundPlayback, token: number): Promise<void> {
  if (token !== playToken) {
    handle.stop()
    return Promise.resolve()
  }
  current = handle
  return handle.done.then(() => {
    if (current === handle) current = null
  })
}

/** 每会话最多一次的自动播放；永不抛错。 */
function tryAutoPlay(): void {
  if (autoPlayLock) return
  if (!markAttempted()) return
  if (!settings.enabled) return
  autoPlayLock = (async () => {
    const token = ++playToken
    try {
      const handle = await playStartupSound(settings.preset)
      await track(handle, token)
    } catch (error) {
      console.warn('[startup-sound] 自动播放被跳过', error)
    } finally {
      autoPlayLock = null
    }
  })()
}

/** 试听预览：先停旧段再播放，不消费自动播放标记；失败抛给 UI。 */
async function preview(preset: StartupSoundPreset = settings.preset): Promise<void> {
  stop()
  const token = playToken
  const handle = await playStartupSound(preset)
  await track(handle, token)
}

/** 停止播放并释放并发锁；不会清除会话级自动播放标记。 */
function dispose(): void {
  stop()
  autoPlayLock = null
}

/** 测试专用复位；生产代码不得用它清除会话标记。 */
function resetForTests(): void {
  dispose()
  fallbackAttempted = false
  try {
    window.sessionStorage.removeItem(STARTUP_SOUND_ATTEMPT_KEY)
  } catch {
    // 存储不可用时忽略
  }
}

export const startupSoundStore = {
  settings,
  configure,
  tryAutoPlay,
  preview,
  stop,
  dispose,
  resetForTests
}
