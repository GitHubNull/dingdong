/**
 * 查看器标记（选区高亮 + 行号书签注释）接线：受控对接库 GHttpMessageViewer，
 * 一次性/永久分级由 messageAnnotations store 承接（模块切换内存保留、永久标记入工程文件）。
 */
import { computed, watch } from 'vue'
import {
  getBookmarkMarks,
  getHighlightMarks,
  initMessageAnnotations,
  setBookmarkSideMarks,
  setHighlightSideMarks,
  type HighlightSide,
  type StoredBookmarkMark,
  type StoredHighlightMark
} from '@/stores/messageAnnotations'

export function useViewerAnnotations(getKey: () => string | null) {
  const annotationKey = computed(getKey)
  if (annotationKey.value) initMessageAnnotations()
  watch(annotationKey, key => {
    if (key) initMessageAnnotations()
  })

  const viewerHighlights = computed(() => {
    const key = annotationKey.value
    if (!key) return undefined
    const marks = getHighlightMarks(key)
    return { request: marks.request, response: marks.response }
  })

  const viewerBookmarks = computed(() => {
    const key = annotationKey.value
    if (!key) return undefined
    const marks = getBookmarkMarks(key)
    return { request: marks.request, response: marks.response }
  })

  function onHighlightsUpdate(next: Partial<Record<HighlightSide, StoredHighlightMark[]>>): void {
    const key = annotationKey.value
    if (!key) return
    if (next.request) setHighlightSideMarks(key, 'request', next.request)
    if (next.response) setHighlightSideMarks(key, 'response', next.response)
  }

  function onBookmarksUpdate(next: Partial<Record<HighlightSide, StoredBookmarkMark[]>>): void {
    const key = annotationKey.value
    if (!key) return
    if (next.request) setBookmarkSideMarks(key, 'request', next.request)
    if (next.response) setBookmarkSideMarks(key, 'response', next.response)
  }

  return { viewerHighlights, viewerBookmarks, onHighlightsUpdate, onBookmarksUpdate }
}
