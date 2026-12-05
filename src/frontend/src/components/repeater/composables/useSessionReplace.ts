/**
 * 重放器「会话管理」菜单动作（工具栏按钮 + 请求报文右键共用）：
 * 替换请求（session_apply_to_request 试算后就地并回编辑器）、切换角色、取消激活、
 * 从报文导入/更新会话（预填当前编辑器报文）、采集字段。会话列表仅含启用会话。
 */

import { computed, ref } from 'vue'
import type { RequestItem } from '@/services/api'
import { i18n } from '@/i18n'
import { toast } from '@/composables/useToast'
import { sessionStore } from '@/stores/session'
import {
  mergeAppliedRequest,
  requestDataOf
} from '@/components/session/applyMessage'
import {
  collectFieldsFromRequest,
  deactivateSessionAndSave,
  rawTextOfRequest,
  switchSessionAndSave
} from '@/components/session/sessionMenuOps'
import type { SessionMenuEntry } from '@/components/request-list/sessionSendMenuModel'

interface Options {
  getRequest: () => RequestItem | null
  onApplied: (request: RequestItem) => void
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function useSessionReplace(options: Options) {
  const t = i18n.global.t
  const pickerOpen = ref(false)
  const menuOpen = ref(false)
  const menuX = ref(0)
  const menuY = ref(0)
  const parseOpen = ref(false)
  const updateOpen = ref(false)
  const menuRaw = ref('')
  const updateSessionId = ref<string | null>(null)

  const sessions = computed<SessionMenuEntry[]>(() =>
    sessionStore.config.value.sessions
      .filter((item) => item.enabled)
      .map((item) => ({
        id: item.id,
        name: item.name,
        group: item.group,
        active: item.active,
        enabled: item.enabled
      }))
  )

  async function open(): Promise<void> {
    if (!options.getRequest()) return
    await sessionStore.ensureLoaded()
    pickerOpen.value = true
  }

  async function openContextMenu(pos: { x: number; y: number }): Promise<void> {
    if (!options.getRequest()) return
    await sessionStore.ensureLoaded()
    menuX.value = pos.x
    menuY.value = pos.y
    menuOpen.value = true
  }

  function closeContextMenu(): void {
    menuOpen.value = false
  }

  async function apply(sessionId: string): Promise<void> {
    const request = options.getRequest()
    if (!request || !sessionId) return
    try {
      const result = await sessionStore.applyToRequest(sessionId, requestDataOf(request))
      const merged = mergeAppliedRequest(request, result.request)
      if (!merged) throw new Error(t('session.menu.mergeFailed'))
      pickerOpen.value = false
      menuOpen.value = false
      options.onApplied(merged)
      if (result.applied > 0) {
        toast.success(
          t('session.apply.done', { name: result.sessionName, count: result.applied })
        )
      } else {
        toast.info(t('session.apply.none', { name: result.sessionName }))
      }
    } catch (error) {
      toast.error(t('session.apply.failed', { message: messageOf(error) }))
    }
  }

  async function openImport(): Promise<void> {
    const request = options.getRequest()
    if (!request) return
    await sessionStore.ensureLoaded()
    menuRaw.value = rawTextOfRequest(request)
    parseOpen.value = true
  }

  async function openUpdate(sessionId: string): Promise<void> {
    const request = options.getRequest()
    if (!request) return
    await sessionStore.ensureLoaded()
    updateSessionId.value = sessionId || null
    menuRaw.value = rawTextOfRequest(request)
    updateOpen.value = true
  }

  async function switchTo(sessionId: string): Promise<void> {
    await switchSessionAndSave(sessionId)
  }

  async function deactivate(): Promise<void> {
    await deactivateSessionAndSave()
  }

  async function collect(): Promise<void> {
    const request = options.getRequest()
    if (!request) return
    await collectFieldsFromRequest(request)
  }

  return {
    pickerOpen,
    sessions,
    open,
    apply,
    menuOpen,
    menuX,
    menuY,
    openContextMenu,
    closeContextMenu,
    parseOpen,
    updateOpen,
    menuRaw,
    updateSessionId,
    openImport,
    openUpdate,
    switchTo,
    deactivate,
    collect
  }
}
