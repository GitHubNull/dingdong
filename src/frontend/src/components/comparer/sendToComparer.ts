import type { RequestItem } from '@/services/api'
import { apiService } from '@/services/api'
import { comparerStore, type ComparerSide } from '@/stores/comparer'
import { moduleFlash } from '@/stores/moduleFlash'
import { navigationStore } from '@/stores/navigation'

import { buildMessageBytes, type MessageType } from '../repeater/composables/messageBytes'

export interface SendToComparerOptions {
  type?: MessageType
  side?: ComparerSide
}

function labelOf(request: RequestItem): string {
  return request.url || request.host
}

export function hasResponseData(request: RequestItem): boolean {
  return Boolean(
    request.hasResponse
    || request.statusCode > 0
    || request.responseLength > 0
    || request.responseBody
    || request.responseBodyBase64
  )
}

async function messageText(request: RequestItem, type: MessageType): Promise<string> {
  let full = request
  try {
    const detail = await apiService.getRequestDetail(request.id)
    if (detail) full = { ...request, ...detail }
  } catch {
    // 详情拉取失败时退化为列表行已有的元数据（无正文）。
  }
  const { bytes } = buildMessageBytes(full, type)
  return new TextDecoder('utf-8').decode(bytes)
}

/** 「发送到比较」单条：补全详情 → 还原原始请求/响应报文 → 追加指定侧并切模块。 */
export async function sendRequestToComparer(request: RequestItem, opts?: SendToComparerOptions): Promise<void> {
  const text = await messageText(request, opts?.type ?? 'request')
  comparerStore.sendToComparer(text, { side: opts?.side ?? 'left', label: labelOf(request) })
}

/** 批量：逐条追加到指定侧候选（各自补全详情），末尾统一切到比较模块一次。 */
export async function sendRequestsToComparer(requests: RequestItem[], opts?: SendToComparerOptions): Promise<void> {
  for (const request of requests) {
    const text = await messageText(request, opts?.type ?? 'request')
    comparerStore.addItem(opts?.side ?? 'left', text, 'send', labelOf(request))
  }
  if (requests.length > 0) {
    moduleFlash.notifyModuleSent('comparer')
    navigationStore.openModule('comparer')
  }
}
