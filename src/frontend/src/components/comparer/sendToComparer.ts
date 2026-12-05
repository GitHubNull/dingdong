import type { RequestItem } from '@/services/api'
import { apiService } from '@/services/api'
import { comparerStore } from '@/stores/comparer'
import { moduleFlash } from '@/stores/moduleFlash'
import { navigationStore } from '@/stores/navigation'

import { buildMessageBytes } from '../repeater/composables/messageBytes'

function labelOf(request: RequestItem): string {
  return request.url || request.host
}

async function requestMessageText(request: RequestItem): Promise<string> {
  let full = request
  try {
    const detail = await apiService.getRequestDetail(request.id)
    if (detail) full = { ...request, ...detail }
  } catch {
    // 详情拉取失败时退化为列表行已有的元数据（无正文）。
  }
  const { bytes } = buildMessageBytes(full, 'request')
  return new TextDecoder('utf-8').decode(bytes)
}

/** 「发送到比较」单条：补全详情 → 还原原始请求报文 → 追加左侧并切模块。 */
export async function sendRequestToComparer(request: RequestItem): Promise<void> {
  const text = await requestMessageText(request)
  comparerStore.sendToComparer(text, { label: labelOf(request) })
}

/** 批量：逐条追加到左侧候选（各自补全详情），末尾统一切到比较模块一次。 */
export async function sendRequestsToComparer(requests: RequestItem[]): Promise<void> {
  for (const request of requests) {
    const text = await requestMessageText(request)
    comparerStore.addItem('left', text, 'send', labelOf(request))
  }
  if (requests.length > 0) {
    moduleFlash.notifyModuleSent('comparer')
    navigationStore.openModule('comparer')
  }
}
