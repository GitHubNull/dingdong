import { i18n } from '@/i18n'
import type { ResourcePool } from '@/services/api'

import { DEFAULT_THROTTLE_STATUSES } from './poolPresetFormat'

export interface PoolPreset extends ResourcePool {
  id: string
  name: string
}

export function defaultPoolPreset(name?: string): PoolPreset {
  return {
    id: '',
    name: name ?? i18n.global.t('intruder.poolStorage.defaultName'),
    concurrency: 4,
    delayMs: 0,
    delayMode: 'fixed',
    incrementStepMs: 100,
    autoThrottle: false,
    throttleStatuses: [...DEFAULT_THROTTLE_STATUSES]
  }
}
