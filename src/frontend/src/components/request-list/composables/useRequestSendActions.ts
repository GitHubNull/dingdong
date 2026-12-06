import type { RequestItem } from '@/services/api'

interface RequestSendEmits {
  (e: 'send-to-repeater', request: RequestItem): void
  (e: 'send-to-intruder', request: RequestItem): void
  (e: 'send-to-mock', request: RequestItem): void
  (e: 'send-to-hammer', request: RequestItem): void
  (e: 'send-to-authz', request: RequestItem): void
  (e: 'send-to-comparer', request: RequestItem): void
  (e: 'batch-send-to-repeater'): void
  (e: 'batch-send-to-intruder'): void
  (e: 'batch-send-to-mock'): void
  (e: 'batch-send-to-comparer'): void
  (e: 'close'): void
}

/** 右键菜单的发送动作：单条需有 request，批量直接转发；执行后一并关闭菜单。 */
export function useRequestSendActions(
  props: { request: RequestItem | null },
  emit: RequestSendEmits
) {
  function withRequest(action: (request: RequestItem) => void): void {
    if (!props.request) return
    action(props.request)
    emit('close')
  }

  function batch(action: () => void): void {
    action()
    emit('close')
  }

  return {
    handleSendToRepeater: () => withRequest((request) => emit('send-to-repeater', request)),
    handleSendToIntruder: () => withRequest((request) => emit('send-to-intruder', request)),
    handleSendToMock: () => withRequest((request) => emit('send-to-mock', request)),
    handleSendToHammer: () => withRequest((request) => emit('send-to-hammer', request)),
    handleSendToAuthz: () => withRequest((request) => emit('send-to-authz', request)),
    handleSendToComparer: () => withRequest((request) => emit('send-to-comparer', request)),
    handleBatchSendToRepeater: () => batch(() => emit('batch-send-to-repeater')),
    handleBatchSendToIntruder: () => batch(() => emit('batch-send-to-intruder')),
    handleBatchSendToMock: () => batch(() => emit('batch-send-to-mock')),
    handleBatchSendToComparer: () => batch(() => emit('batch-send-to-comparer'))
  }
}
