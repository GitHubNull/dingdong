import { onMounted, reactive, ref } from 'vue'
import { ipcApiService } from '@/services/api/ipcApiService'

export interface CredentialPromptRequest {
  challengeId: string
  host: string
  authType: string
  realm: string
  scheme: number
  authScope: string
  timeoutMs: number
}

export interface CredentialForm {
  username: string
  password: string
  domain: string
  domainHostname: string
}

/**
 * 平台认证失败时的凭据弹窗：串行处理队列，120s 后端超时由弹窗倒计时提示。
 */
export function useCredentialPrompt() {
  const queue = ref<CredentialPromptRequest[]>([])
  const current = ref<CredentialPromptRequest | null>(null)
  const visible = ref(false)
  const remainingMs = ref(0)
  const submitting = ref(false)
  const form = reactive<CredentialForm>({
    username: '',
    password: '',
    domain: '',
    domainHostname: ''
  })

  let ticker: ReturnType<typeof setInterval> | null = null

  function startTicker(): void {
    stopTicker()
    ticker = setInterval(() => {
      remainingMs.value = Math.max(0, remainingMs.value - 1000)
    }, 1000)
  }

  function stopTicker(): void {
    if (ticker) {
      clearInterval(ticker)
      ticker = null
    }
  }

  function showNext(): void {
    current.value = queue.value.shift() ?? null
    visible.value = Boolean(current.value)
    if (current.value) {
      remainingMs.value = current.value.timeoutMs
      form.username = ''
      form.password = ''
      form.domain = ''
      form.domainHostname = ''
      startTicker()
    } else {
      stopTicker()
    }
  }

  function enqueue(request: CredentialPromptRequest): void {
    if (current.value?.challengeId === request.challengeId) return
    queue.value.push(request)
    if (!visible.value) showNext()
  }

  async function respond(reply: CredentialForm | null): Promise<void> {
    if (!current.value) return
    submitting.value = true
    try {
      await ipcApiService.respondNetworkCredentials(
        current.value.challengeId,
        reply ? { ...reply } : null
      )
    } catch (error) {
      console.warn('respond credentials failed:', error)
    } finally {
      submitting.value = false
      visible.value = false
      current.value = null
      showNext()
    }
  }

  function submit(): void {
    void respond({ ...form })
  }

  function cancel(): void {
    void respond(null)
  }

  onMounted(() => {
    ipcApiService.onNetworkCredentialsRequired((data: CredentialPromptRequest) => {
      enqueue(data)
    })
  })

  return { visible, current, remainingMs, submitting, form, submit, cancel }
}
