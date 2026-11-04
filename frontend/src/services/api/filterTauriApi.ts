import { invoke } from '@tauri-apps/api/core'
import type {
  FilterResult,
  FilterScript,
  RequestFilterOperationConfig,
  ScopeConfig
} from './apiTypes'
import { mapFilterResult } from './filterResultMapper'

export const filterTauriApi = {
  async filterRequests(
    operationId: string,
    ids: string[],
    config: RequestFilterOperationConfig
  ): Promise<FilterResult> {
    const result = await invoke('filter_requests', {
      operationId,
      ids: ids.map(Number).filter(Number.isFinite),
      config
    })
    return mapFilterResult(result)
  },

  async cancelRequestFilter(operationId: string): Promise<void> {
    await invoke('cancel_request_filter', { operationId })
  },

  getScope(): Promise<ScopeConfig> {
    return invoke('get_scope')
  },

  saveScope(config: ScopeConfig): Promise<ScopeConfig> {
    return invoke('save_scope', { config })
  },

  loadScopeFile(path: string): Promise<ScopeConfig> {
    return invoke('load_scope_file', { path })
  },

  getFilterScriptLibrary(): Promise<FilterScript[]> {
    return invoke('get_filter_script_library')
  },

  upsertFilterScript(script: FilterScript): Promise<FilterScript> {
    return invoke('upsert_filter_script', { script })
  },

  setFilterScriptEnabled(id: string, enabled: boolean): Promise<FilterScript[]> {
    return invoke('set_filter_script_enabled', { id, enabled })
  },

  deleteFilterScript(id: string): Promise<boolean> {
    return invoke('delete_filter_script', { id })
  },

  loadFilterScriptFile(path: string): Promise<FilterScript> {
    return invoke('load_filter_script_file', { path })
  },

  readClipboardText(): Promise<string> {
    return invoke('read_clipboard_text')
  },

  readTextFile(path: string): Promise<string> {
    return invoke('read_text_file', { path })
  }
}
