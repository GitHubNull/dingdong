import { ref } from 'vue'

export type ViewMode = 'left-right' | 'top-bottom' | 'tabs'

export const viewLayoutStore = {
  historyViewMode: ref<ViewMode>('left-right'),
  messageViewMode: ref<ViewMode>('tabs')
}
