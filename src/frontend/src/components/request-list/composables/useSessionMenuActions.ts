/**
 * HTTP 历史右键「会话管理」动作：
 * 替换请求并发送到重放器 / 切换角色 / 取消激活 / 从报文导入会话 / 从报文更新会话 / 采集字段。
 * 会话数据懒加载；历史行无正文时先经详情补全；共享动作见 sessionMenuOps。
 * 返回 reactive 袋：容器整包用于模板绑定，避免逐项解构。
 */

import { reactive, ref, type Ref } from 'vue'
import type { RequestItem } from '@/services/api'
import { apiService } from '@/services/api'
import { i18n } from '@/i18n'
import { toast } from '@/composables/useToast'
import { sessionStore } from '@/stores/session'
import {
  mergeAppliedRequest,
  requestDataOf,
  sessionReplacedRequestId
} from '@/components/session/applyMessage'
import {
  collectFieldsFromRequest,
  deactivateSessionAndSave,
  rawTextOfRequest,
  switchSessionAndSave
} from '@/components/session/sessionMenuOps'

interface Options {
  contextMenu: Ref<{ show: boolean; request: RequestItem | null }>
  onSendToRepeater: (requests: RequestItem[]) => void
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function loadFullRequest(row: RequestItem): Promise<RequestItem> {
  try {
    const detail = await apiService.getRequestDetail(row.id)
    return detail ? { ...row, ...detail } : row
  } catch {
    return row
  }
}

export function useSessionMenuActions(options: Options) {
  const t = i18n.global.t
  const parseDialogOpen = ref(false)
  const updateDialogOpen = ref(false)
  const sessionRaw = ref('')
  const updateSessionId = ref<string | null>(null)

  async function handleSessionReplace(sessionId: string): Promise<void> {
    const row = options.contextMenu.value.request
    if (!row) return
    try {
      await sessionStore.ensureLoaded()
      const full = await loadFullRequest(row)
      const result = await sessionStore.applyToRequest(sessionId, requestDataOf(full))
      const updated = mergeAppliedRequest(full, result.request)
      if (!updated) throw new Error(t('session.menu.mergeFailed'))
      options.onSendToRepeater([{ ...updated, id: sessionReplacedRequestId() }])
      if (result.applied > 0) {
        toast.success(
          t('session.menu.replaceDone', { name: result.sessionName, count: result.applied })
        )
      } else {
        toast.info(t('session.menu.replaceNone', { name: result.sessionName }))
      }
    } catch (error) {
      toast.error(t('session.menu.replaceFailed', { message: messageOf(error) }))
    }
  }

  async function handleSessionSwitch(sessionId: string): Promise<void> {
    await switchSessionAndSave(sessionId)
  }

  async function handleSessionDeactivate(): Promise<void> {
    await deactivateSessionAndSave()
  }

  async function handleSessionOpenImport(): Promise<void> {
    const row = options.contextMenu.value.request
    if (!row) return
    await sessionStore.ensureLoaded()
    sessionRaw.value = rawTextOfRequest(await loadFullRequest(row))
    parseDialogOpen.value = true
  }

  async function handleSessionOpenUpdate(sessionId: string): Promise<void> {
    const row = options.contextMenu.value.request
    if (!row) return
    await sessionStore.ensureLoaded()
    updateSessionId.value = sessionId || null
    sessionRaw.value = rawTextOfRequest(await loadFullRequest(row))
    updateDialogOpen.value = true
  }

  async function handleSessionCollect(): Promise<void> {
    const row = options.contextMenu.value.request
    if (!row) return
    await collectFieldsFromRequest(await loadFullRequest(row))
  }

  return reactive({
    parseDialogOpen,
    updateDialogOpen,
    sessionRaw,
    updateSessionId,
    handleSessionReplace,
    handleSessionSwitch,
    handleSessionDeactivate,
    handleSessionOpenImport,
    handleSessionOpenUpdate,
    handleSessionCollect
  })
}
