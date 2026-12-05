/**
 * 「发送到 X」入口闪烁：发送成功后目标模块的底部入口图标高亮闪烁 3 次
 * （重放/攻击/编解码器/比较/并发测试/Mock 共用），MenuToolbar 监听 flashTick 重放动画。
 */

import { ref } from 'vue'

import type { MainModule } from './navigation'

/** 最近一次发送的目标模块。 */
const lastModule = ref<MainModule | null>(null)
/** 每次成功发送 +1，MenuToolbar 监听后重启闪烁动画。 */
const flashTick = ref(0)

function notifyModuleSent(module: MainModule): void {
  lastModule.value = module
  flashTick.value += 1
}

export const moduleFlash = {
  lastModule,
  flashTick,
  notifyModuleSent
}
