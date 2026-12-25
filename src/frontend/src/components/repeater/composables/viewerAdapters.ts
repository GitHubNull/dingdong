/**
 * 报文查看器适配层的纯辅助函数：RequestItem ↔ 库 HttpMessagePayload/Meta、
 * 编辑阻断判定、发送目标构造与动作分发。
 */
import type { RequestItem } from '@/services/api'
import { isBinaryContentType } from '@/utils/encoding'
import { hostWithTarget } from '@/utils/requestTarget'
import { comparerStore } from '@/stores/comparer'
import { decoderStore } from '@/stores/decoder'
import { intruderTargetsStore } from '@/stores/intruderTargets'
import { DdBraces, DdScales, DdSend } from '@/components/ui/icon/ddCompatIcons'
import { buildMessageContent, getStatusText } from './useMessageContent'
import { buildMessageBytes } from './messageBytes'
import type { Component } from 'vue'

export type MessageKind = 'request' | 'response'
export type DisplayMode = 'raw' | 'pretty' | 'hex' | 'render' | 'pipeline'

export interface FontSettings {
  family: string
  size: number
  lineHeight: number
}

export interface SendTarget {
  id: string
  label: string
  icon?: Component
}

export type ExportFormat = 'visiblePng' | 'copyVisible' | 'fullPng' | 'copyFull' | 'copy' | 'download'

export interface HttpMessagePayload {
  content: string | Uint8Array
  contentType?: string
  bytes?: Uint8Array
}

export interface HttpMessageMeta {
  protocol?: string
  method?: string
  url?: string
  status?: number
  statusText?: string
  badges?: string[]
}

export interface HttpExtraView {
  id: string
  label: string
  view?: 'raw' | 'pretty' | 'hex' | 'render'
}

export type HttpContextMenuMode = 'library' | 'none' | 'custom'

export interface HttpRenderServices {
  saveFile?: (content: string, filename: string, mime: string) => Promise<void> | void
  copyText?: (text: string) => Promise<void> | void
}

export function headerValueOf(
  headers: Record<string, string | string[]> | undefined,
  name: string
): string {
  if (!headers) return ''
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name)
  const value = entry?.[1]
  if (value === undefined) return ''
  return Array.isArray(value) ? value.join(', ') : String(value)
}

export function contentTypeOf(message: RequestItem, kind: MessageKind): string {
  const headers = (kind === 'request' ? message.headers : message.responseHeaders) as
    | Record<string, string | string[]>
    | undefined
  const fromHeaders = headerValueOf(headers, 'content-type')
  if (kind === 'response') return message.contentType || fromHeaders || 'text/plain'
  return fromHeaders || 'text/plain'
}

export function messageContentOf(message: RequestItem | null, kind: MessageKind): string {
  return buildMessageContent(message, kind)
}

export function messagePayloadOf(
  message: RequestItem | null,
  kind: MessageKind
): HttpMessagePayload | null {
  if (!message) return null
  const raw = buildMessageBytes(message, kind)
  return {
    content: buildMessageContent(message, kind),
    contentType: contentTypeOf(message, kind),
    bytes: raw.bytes
  }
}

export function messageMetaOf(
  message: RequestItem | null,
  kind: MessageKind,
  decodedLabel: string
): HttpMessageMeta | undefined {
  if (!message) return undefined
  if (kind === 'request') {
    return {
      protocol: 'HTTP/1.1',
      method: message.method,
      url: hostWithTarget(message),
      badges: message.decodedBy?.length ? [decodedLabel] : []
    }
  }
  return {
    protocol: 'HTTP/1.1',
    status: message.statusCode,
    statusText: getStatusText(message.statusCode || 0)
  }
}

export function editBlockReasonOf(
  message: RequestItem | null,
  kind: MessageKind
): 'binary' | 'encoded' | null {
  if (!message) return null
  const headers = (kind === 'request' ? message.headers : message.responseHeaders) as
    | Record<string, string | string[]>
    | undefined
  const encoding = headerValueOf(headers, 'content-encoding')
  const body = kind === 'request' ? message.requestBody : message.responseBody
  const rawBase64 = kind === 'request' ? message.requestBodyBase64 : message.responseBodyBase64
  if (!body && !rawBase64) return null
  if (encoding && encoding.toLowerCase() !== 'identity') return 'encoded'
  if (isBinaryContentType(contentTypeOf(message, kind))) return 'binary'
  return null
}

export interface SendTargetContext {
  kind: MessageKind
  view: DisplayMode
  showSendToRepeater?: boolean
  showSendToIntruder?: boolean
  showSessionApply?: boolean
  hasManualBinding?: boolean
  t: (key: string) => string
}

export function buildSendTargets(ctx: SendTargetContext): SendTarget[] {
  const targets: SendTarget[] = []
  if (ctx.kind === 'request' && ctx.view !== 'pipeline') {
    if (ctx.showSendToRepeater) {
      targets.push({ id: 'repeater', label: ctx.t('repeater.msgSection.sendToRepeater'), icon: DdSend })
    }
    if (ctx.showSendToIntruder && !ctx.hasManualBinding) {
      targets.push({ id: 'intruder', label: ctx.t('repeater.msgSection.sendToIntruder') })
    }
    if (ctx.showSessionApply) {
      targets.push({ id: 'session', label: ctx.t('session.apply.label') })
    }
  }
  targets.push(
    { id: 'decoder', label: ctx.t('repeater.msgSection.sendToDecoder'), icon: DdBraces },
    { id: 'comparer-left', label: ctx.t('comparer.send.toLeft'), icon: DdScales },
    { id: 'comparer-right', label: ctx.t('comparer.send.toRight'), icon: DdScales }
  )
  return targets
}

export interface SendTargetHandlers {
  kind: MessageKind
  content: string
  message: RequestItem | null
  sendToRepeater?: (message: RequestItem) => void
  applySession?: () => void
}

export function runSendTarget(targetId: string, h: SendTargetHandlers): void {
  const requestOnly = targetId === 'repeater' || targetId === 'intruder' || targetId === 'session'
  if (requestOnly && h.kind !== 'request') return
  const message = h.message
  switch (targetId) {
    case 'repeater':
      if (message) h.sendToRepeater?.(message)
      break
    case 'intruder':
      if (message) void intruderTargetsStore.addTargets([message])
      break
    case 'session':
      h.applySession?.()
      break
    case 'decoder':
      decoderStore.sendToDecoder(h.content)
      break
    case 'comparer-left':
      if (message) {
        comparerStore.sendToComparer(h.content, { side: 'left', label: message.url || message.host })
      }
      break
    case 'comparer-right':
      if (message) {
        comparerStore.sendToComparer(h.content, { side: 'right', label: message.url || message.host })
      }
      break
    default:
      break
  }
}
