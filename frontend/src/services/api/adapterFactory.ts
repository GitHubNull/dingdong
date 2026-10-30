import type { CommunicationAdapter } from './communicationAdapter'
import { TauriAdapter } from './tauriAdapter'
import { WebDebugAdapter } from './webDebugAdapter'

export function createCommunicationAdapter(
  isDevelopment: boolean = import.meta.env.DEV
): CommunicationAdapter {
  const internals = typeof window === 'undefined'
    ? undefined
    : (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
  if (internals) return new TauriAdapter()
  if (isDevelopment) return new WebDebugAdapter()
  return new TauriAdapter()
}
