import { ref } from 'vue'
import type { FilterConfig } from '@/composables/requestFilterTypes'

const active = ref<FilterConfig | null>(null)

function deepCopy(filters: FilterConfig): FilterConfig {
  return JSON.parse(JSON.stringify(filters)) as FilterConfig
}

export const requestListFilterStore = {
  active,
  remember(filters: FilterConfig): void {
    active.value = deepCopy(filters)
  },
  takeInitial(): Partial<FilterConfig> | undefined {
    return active.value ? deepCopy(active.value) : undefined
  }
}
