/**
 * 查看器选区高亮标记接线：受控对接库 GHttpMessageViewer，
 * 一次性/永久分级由 messageHighlights store 承接（模块切换内存保留、永久标记入工程文件）。
 */
import { computed, watch } from 'vue'
import {
  getHighlightMarks,
  initMessageHighlights,
  setHighlightSideMarks,
  type HighlightSide,
  type StoredHighlightMark
} from '@/stores/messageHighlights'

export function useViewerHighlights(getKey: () => string | null) {
  const highlightKey = computed(getKey)
  if (highlightKey.value) initMessageHighlights()
  watch(highlightKey, key => {
    if (key) initMessageHighlights()
  })

  const viewerHighlights = computed(() => {
    const key = highlightKey.value
    if (!key) return undefined
    const marks = getHighlightMarks(key)
    return { request: marks.request, response: marks.response }
  })

  function onHighlightsUpdate(next: Partial<Record<HighlightSide, StoredHighlightMark[]>>): void {
    const key = highlightKey.value
    if (!key) return
    if (next.request) setHighlightSideMarks(key, 'request', next.request)
    if (next.response) setHighlightSideMarks(key, 'response', next.response)
  }

  return { viewerHighlights, onHighlightsUpdate }
}
