/**
 * 会话右键菜单共享动作：切换角色 / 取消激活 / 采集字段 / 原始报文构建。
 * HTTP 历史与重放器两处「会话管理」菜单共用；切换与采集直接保存当前作用域草稿。
 */

import type { RequestItem } from '@/services/api'
import { i18n } from '@/i18n'
import { toast } from '@/composables/useToast'
import { sessionStore } from '@/stores/session'
import { bytesToBase64 } from '@/utils/encoding'
import { buildMessageBytes } from '@/components/repeater/composables/messageBytes'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** 请求的原始报文文本（调用方保证 request 已含正文）。 */
export function rawTextOfRequest(request: RequestItem): string {
  const { bytes } = buildMessageBytes(request, 'request')
  return new TextDecoder('utf-8').decode(bytes)
}

/** 切换角色：激活指定会话并直接保存当前作用域。 */
export async function switchSessionAndSave(sessionId: string): Promise<void> {
  await sessionStore.ensureLoaded()
  const target = sessionStore.config.value.sessions.find((item) => item.id === sessionId)
  if (!target) return
  sessionStore.setActive(sessionId)
  const saved = await sessionStore.save()
  if (saved) toast.success(i18n.global.t('session.menu.switchDone', { name: target.name }))
}

/** 取消激活并直接保存当前作用域；无激活会话时不动。 */
export async function deactivateSessionAndSave(): Promise<void> {
  await sessionStore.ensureLoaded()
  if (!sessionStore.config.value.sessions.some((item) => item.active)) return
  sessionStore.clearActive()
  const saved = await sessionStore.save()
  if (saved) toast.success(i18n.global.t('session.menu.deactivateDone'))
}

/** 采集字段：解析请求候选字段（关键词预勾选），去重追加到字段定义并直接保存。 */
export async function collectFieldsFromRequest(request: RequestItem): Promise<void> {
  const t = i18n.global.t
  try {
    await sessionStore.ensureLoaded()
    const { bytes } = buildMessageBytes(request, 'request')
    const result = await sessionStore.parseMessage(bytesToBase64(bytes))
    const picked = result.candidates.filter((candidate) => candidate.autoSelected)
    if (!picked.length) {
      toast.info(t('session.menu.collectEmpty'))
      return
    }
    const defs = sessionStore.config.value.fieldDefs
    let added = 0
    for (const candidate of picked) {
      const exists = defs.some(
        (def) => def.fieldName === candidate.name && def.position === candidate.location
      )
      if (exists) continue
      defs.push({
        id: sessionStore.newId(),
        fieldName: candidate.name,
        position: candidate.location,
        expression: candidate.expression,
        remark: '',
        enabled: true
      })
      added += 1
    }
    if (!added) {
      toast.info(t('session.menu.collectExists'))
      return
    }
    const saved = await sessionStore.save()
    if (saved) toast.success(t('session.menu.collectDone', { count: added }))
  } catch (error) {
    toast.error(t('session.menu.collectFailed', { message: messageOf(error) }))
  }
}
