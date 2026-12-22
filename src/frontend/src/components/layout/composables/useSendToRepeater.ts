/**
 * 「发送到重放」汇聚逻辑：每次发送都新建重放条目（允许重复），补全正文后换发前端
 * 唯一 id（原始后端 id 存入 sourceRequestId）；成功后通知入口闪烁，按设置决定是否
 * 自动跳转重放模块并定位刚发送的条目。
 *
 * 条目数组已提升到共享 inbox（stores/repeaterInbox.ts），绑定重放等路径可直接追加。
 */

import type { RequestItem } from '@/services/api'
import { apiService } from '@/services/api'
import { appendPreparedRepeaterRequests, repeaterRequests } from '@/stores/repeaterInbox'
import { newRepeaterEntryId } from '@/utils/repeaterEntryId'

export function useSendToRepeater() {
  const handleSendToRepeater = async (requests: RequestItem[]) => {
    if (!requests.length) return

    // 列表 DTO 不含正文，先用原始后端 id 补全详情，再换发前端条目 id
    // 条目 id 在等待详情前同步生成，确保批量发送时 id 时间戳顺序与列表顺序一致
    const enriched = await Promise.all(requests.map(async (request) => {
      const entryId = newRepeaterEntryId()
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
        id: entryId
      }
    }))

    appendPreparedRepeaterRequests(enriched)
  }

  return { repeaterRequests, handleSendToRepeater }
}
