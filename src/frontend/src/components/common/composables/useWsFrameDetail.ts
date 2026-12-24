/**
 * WebSocket 帧详情逻辑：字节/文本载荷、视图可用性、hex/文本搜索编排与二进制下载。
 * 从 WebSocketMessageDetail.vue 拆出以满足组件 script 行数门禁。
 */
import { computed, ref, watch, type Ref } from 'vue'
import { formatDateTimeMs } from '@/stores/datetimeFormat'
import type { WebSocketMessage, WsFrameType } from '@/services/api'
import { base64ToBytes } from '@/utils/encoding'
import { useMessageTransfer } from '@/composables/useMessageTransfer'
import { codeFontSettings } from '@/stores/codeFont'
import { decodeUtf8Strict, isPrintableText } from '@/utils/wsPrintable'
import { useI18n } from 'vue-i18n'
import {
  activeWsMatch as activeMatchOf,
  DEFAULT_WS_SEARCH_OPTIONS,
  nextWsMatch,
  prevWsMatch,
  searchWsLines,
  type WsSearchOptions,
  type WsSearchState
} from '../wsFrameSearch'

export type WsViewName = 'raw' | 'pretty' | 'hex'

export function useWsFrameDetail(selectedMessage: () => WebSocketMessage | null | undefined) {
  const { t } = useI18n()
  const { downloadBytes } = useMessageTransfer()

  const activeView = ref<WsViewName>('raw')
  const userPicked = ref(false)
  const findQuery = ref('')
  const findOptions = ref<WsSearchOptions>({ ...DEFAULT_WS_SEARCH_OPTIONS })
  const autoScroll = ref(true)
  const hexResults = ref({ count: 0, index: 0 })
  const textSearchState = ref<WsSearchState>({
    query: '',
    options: { ...DEFAULT_WS_SEARCH_OPTIONS },
    matches: [],
    activeIndex: -1
  })
  const textViewRef = ref<{ scrollToLine?: (_line: number) => void } | null>(null)
  const hexViewRef = ref<{ findNext: () => void; findPrevious: () => void } | null>(null)

  const payloadBytes = computed<Uint8Array | null>(() => {
    const message = selectedMessage()
    if (!message) return null
    if (message.type === 'text') {
      return message.text === undefined ? null : new TextEncoder().encode(message.text)
    }
    if (message.dataBase64 === undefined) return null
    return base64ToBytes(message.dataBase64)
  })

  const frameLoaded = computed(() => {
    const message = selectedMessage()
    if (!message) return false
    return message.type === 'text' ? message.text !== undefined : message.dataBase64 !== undefined
  })

  const isPrintable = computed(() => {
    const message = selectedMessage()
    if (!message) return false
    if (message.type === 'text') return isPrintableText(message.text ?? '')
    const bytes = payloadBytes.value
    if (!bytes) return false
    const text = decodeUtf8Strict(bytes)
    return text !== null && isPrintableText(text)
  })

  const availableViews = computed<{ name: WsViewName; label: string }[]>(() => {
    if (!selectedMessage()) return []
    return isPrintable.value
      ? [
          { name: 'raw', label: t('request.wsDetail.raw') },
          { name: 'pretty', label: t('request.wsDetail.pretty') },
          { name: 'hex', label: t('request.wsDetail.hex') }
        ]
      : [{ name: 'hex', label: t('request.wsDetail.hex') }]
  })

  const effectiveView = computed<WsViewName>(() =>
    availableViews.value.some((view) => view.name === activeView.value)
      ? activeView.value
      : isPrintable.value
        ? 'raw'
        : 'hex'
  )

  const rawSoftWrap = computed(() => {
    const text = selectedMessage()?.text
    if (!text) return true
    return text.length <= 200_000 || text.includes('\n')
  })

  watch(
    () => selectedMessage()?.id,
    () => {
      userPicked.value = false
    }
  )

  watch(
    () => [
      selectedMessage()?.id,
      selectedMessage()?.text,
      selectedMessage()?.dataBase64
    ],
    () => {
      if (!selectedMessage() || !frameLoaded.value || userPicked.value) return
      activeView.value = isPrintable.value ? 'raw' : 'hex'
    },
    { immediate: true }
  )

  const payloadText = computed(() => {
    const message = selectedMessage()
    if (!message) return null
    if (message.type === 'text') return message.text ?? null
    const bytes = payloadBytes.value
    return bytes ? decodeUtf8Strict(bytes) : null
  })

  const rawContent = computed(() => {
    const message = selectedMessage()
    if (!message) return ''
    if (message.type === 'text') return message.text ?? ''
    if (message.type === 'close') {
      const reason = payloadText.value
      return t('request.wsDetail.closeFrame', {
        reason: reason ? t('request.wsDetail.closeReason', { reason }) : '',
        size: message.size
      })
    }
    const line = t('request.wsDetail.controlFrame', {
      type: message.type.toUpperCase(),
      size: message.size
    })
    const text = payloadText.value
    return text && isPrintableText(text) ? `${line}\n${text}` : line
  })

  const prettyContent = computed(() => {
    const message = selectedMessage()
    if (!message || message.type === 'close') return rawContent.value
    const text = payloadText.value
    if (text === null || text.length === 0) return rawContent.value
    try {
      return JSON.stringify(JSON.parse(text), null, 2)
    } catch {
      return rawContent.value
    }
  })

  const hexBytes = computed(() => {
    if (!selectedMessage()) return null
    return payloadBytes.value
  })

  const textActiveMatch = computed(() => activeMatchOf(textSearchState.value))
  const matchCount = computed(() =>
    effectiveView.value === 'hex' ? hexResults.value.count : textSearchState.value.matches.length
  )
  const activeIndex = computed(() =>
    effectiveView.value === 'hex' ? hexResults.value.index : textSearchState.value.activeIndex
  )

  const textStyle = computed(() => ({
    fontFamily: codeFontSettings.family,
    '--g-http-font-size': `${codeFontSettings.size}px`,
    '--g-http-line-height': `${Math.round(codeFontSettings.size * codeFontSettings.lineHeight)}px`
  }))

  const resetTextSearch = () => {
    textSearchState.value = { query: '', options: { ...findOptions.value }, matches: [], activeIndex: -1 }
  }

  const onSearch = (query: string, options: WsSearchOptions) => {
    findQuery.value = query
    findOptions.value = { ...options }
    hexResults.value = { count: 0, index: 0 }
    if (!frameLoaded.value) return
    if (query === '' || effectiveView.value === 'hex') {
      resetTextSearch()
      return
    }
    const content = effectiveView.value === 'pretty' ? prettyContent.value : rawContent.value
    const matches = searchWsLines(content.split('\n'), query, options)
    textSearchState.value = { query, options, matches, activeIndex: matches.length ? 0 : -1 }
    if (autoScroll.value) {
      const match = activeMatchOf(textSearchState.value)
      if (match) textViewRef.value?.scrollToLine?.(match.line)
    }
  }

  watch(
    () => [rawContent.value, prettyContent.value, effectiveView.value] as const,
    () => {
      if (findQuery.value) onSearch(findQuery.value, findOptions.value)
    }
  )

  const onHexSearchResults = (payload: { count: number; currentIndex: number }) => {
    hexResults.value = { count: payload.count, index: payload.currentIndex }
  }

  const stepText = (direction: 1 | -1) => {
    const state = textSearchState.value
    if (state.matches.length === 0) return
    textSearchState.value = direction === 1 ? nextWsMatch(state) : prevWsMatch(state)
    if (autoScroll.value) {
      const match = activeMatchOf(textSearchState.value)
      if (match) textViewRef.value?.scrollToLine?.(match.line)
    }
  }

  const handleFindNext = () => {
    if (effectiveView.value === 'hex') {
      hexViewRef.value?.findNext()
      return
    }
    stepText(1)
  }

  const handleFindPrev = () => {
    if (effectiveView.value === 'hex') {
      hexViewRef.value?.findPrevious()
      return
    }
    stepText(-1)
  }

  const pickView = (view: WsViewName) => {
    userPicked.value = true
    activeView.value = view
  }

  const downloadBinary = async () => {
    const message = selectedMessage()
    if (!message) return
    const bytes = payloadBytes.value
    if (!bytes) return
    await downloadBytes({ data: bytes, filename: `ws-frame-${message.id}.bin` })
  }

  const typeLabel = (type: WsFrameType): string => {
    const labels: Record<WsFrameType, string> = {
      text: 'TEXT',
      binary: 'BINARY',
      ping: 'PING',
      pong: 'PONG',
      close: 'CLOSE'
    }
    return labels[type]
  }

  const formatTime = (timestamp: string): string => {
    const date = new Date(timestamp)
    return Number.isNaN(date.getTime()) ? '' : formatDateTimeMs(date)
  }

  const refs = { textViewRef, hexViewRef } as {
    textViewRef: Ref<{ scrollToLine?: (_line: number) => void } | null>
    hexViewRef: Ref<{ findNext: () => void; findPrevious: () => void } | null>
  }

  return {
    ...refs,
    activeView, findQuery, findOptions, autoScroll,
    textSearchState, availableViews, effectiveView, frameLoaded, rawSoftWrap,
    rawContent, prettyContent, hexBytes, textActiveMatch, matchCount, activeIndex, textStyle,
    onSearch, onHexSearchResults, handleFindNext, handleFindPrev, pickView, downloadBinary,
    typeLabel, formatTime
  }
}
