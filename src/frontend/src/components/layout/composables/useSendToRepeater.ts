/**
 * 「发送到重放」汇聚逻辑：每次发送都新建重放条目（允许重复），补全正文后换发前端
 * 唯一 id（原始后端 id 存入 sourceRequestId）；成功后通知入口闪烁，按设置决定是否
 * 自动跳转重放模块并定位刚发送的条目。
 */

import { ref } from 'vue'

import type { RequestItem } from '@/services/api'
import { apiService } from '@/services/api'
import { moduleFlash } from '@/stores/moduleFlash'
import { navigationStore } from '@/stores/navigation'
import { repeaterEntry } from '@/stores/repeaterEntry'
import { newRepeaterEntryId } from '@/utils/repeaterEntryId'

export function useSendToRepeater() {
  const repeaterRequests = ref<RequestItem[]>([])

  const handleSendToRepeater = async (requests: RequestItem[]) => {
    if (!requests.length) return

    // 列表 DTO 不含正文，先用原始后端 id 补全详情，再换发前端条目 id
    const enriched = await Promise.all(requests.map(async (request) => {
      let detail: RequestItem | null = null
      try {
        detail = await apiService.getRequestDetail(request.id)
      } catch {
        // 详情缺失（如会话替换生成的条目）按送入数据发送
      }
      return {
        ...request,
        ...(detail ?? {}),
        sourceRequestId: request.sourceRequestId ?? request.id,
        id: newRepeaterEntryId()
      }
    }))

    repeaterRequests.value = [...repeaterRequests.value, ...enriched]
    const focusId = String(enriched[enriched.length - 1].id)
    moduleFlash.notifyModuleSent('repeater')
    repeaterEntry.notifySentToRepeater(focusId)
    if (repeaterEntry.autoJumpAfterSend.value) {
      navigationStore.openModule('repeater')
    }
  }

  return { repeaterRequests, handleSendToRepeater }
}
