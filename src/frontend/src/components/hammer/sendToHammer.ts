import type { RequestItem } from '@/services/api'
import { apiService } from '@/services/api'
import { moduleFlash } from '@/stores/moduleFlash'
import { navigationStore } from '@/stores/navigation'
import { hammerStore } from '@/stores/hammer'

import { buildMessageBytes } from '../repeater/composables/messageBytes'

/**
 * 「发送到并发测试」：补全详情 → 还原原始请求报文 → 载入编辑器并切模块。
 */
export async function sendRequestToHammer(request: RequestItem): Promise<void> {
  let full = request
  try {
    const detail = await apiService.getRequestDetail(request.id)
    if (detail) full = { ...request, ...detail }
  } catch {
    // 详情拉取失败时退化为列表行已有的元数据（无正文）。
  }
  const { bytes } = buildMessageBytes(full, 'request')
  hammerStore.loadRequest(new TextDecoder('utf-8').decode(bytes))
  moduleFlash.notifyModuleSent('hammer')
  navigationStore.openModule('hammer')
}
