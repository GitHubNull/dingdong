import { ref } from 'vue'

export type ViewMode = 'left-right' | 'top-bottom' | 'tabs'

export const viewLayoutStore = {
  historyViewMode: ref<ViewMode>('left-right'),
  websocketViewMode: ref<ViewMode>('top-bottom'),
  messageViewMode: ref<ViewMode>('tabs')
}
