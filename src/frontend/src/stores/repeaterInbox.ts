/**
 * 重放共享 inbox：把 `useSendToRepeater` 的条目数组提升为模块级共享状态，
 * 供「发送到重放」与绑定重放（手动结果→重放）共用；`RepeaterModule` 经
 * BorderLayoutMain 的 prop 监听同一数组追加条目。
 */

import { ref } from 'vue'

import type { RequestItem } from '@/services/api'
import { moduleFlash } from '@/stores/moduleFlash'
import { navigationStore } from '@/stores/navigation'
import { repeaterEntry } from '@/stores/repeaterEntry'

export const repeaterRequests = ref<RequestItem[]>([])

/** 追加已构造好的条目（不拉详情），触发入口闪烁/定位/自动跳转；返回焦点条目 id。 */
export function appendPreparedRepeaterRequests(items: RequestItem[]): string | null {
  if (!items.length) return null
  repeaterRequests.value = [...repeaterRequests.value, ...items]
  const focusId = String(items[items.length - 1].id)
  moduleFlash.notifyModuleSent('repeater')
  repeaterEntry.notifySentToRepeater(focusId)
  if (repeaterEntry.autoJumpAfterSend.value) {
    navigationStore.openModule('repeater')
  }
  return focusId
}

/** 取出并清空待合并条目：重放模块消费后即从 inbox 移除，避免已删除目标在重挂后复活或重复排序。 */
export function consumeRepeaterRequests(): RequestItem[] {
  if (repeaterRequests.value.length === 0) return []
  const pending = repeaterRequests.value
  repeaterRequests.value = []
  return pending
}

export function resetRepeaterInboxForTests(): void {
  repeaterRequests.value = []
}
