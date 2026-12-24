import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

import {
  normalizeProjectFilePeek,
  normalizeProjectInfo,
  normalizeProjectSettings,
  type CreateProjectInput,
  type ProjectFilePeek,
  type ProjectInfo,
  type ProjectSettings,
  type ProjectSettingsInput,
  type ProjectStatusEvent
} from './projectTypes'

type ProjectEventCallback = (data: ProjectStatusEvent) => void

class ProjectTauriApiService {
  private eventListeners: Map<string, ProjectEventCallback[]> = new Map()
  private unlisteners: UnlistenFn[] = []
  private initializePromise: Promise<void> | null = null

  async initialize(): Promise<void> {
    if (this.initializePromise) return this.initializePromise
    this.initializePromise = (async () => {
      try {
        const unlisten = await listen<ProjectStatusEvent>('project:statusChanged', (event) => {
          this.emitEvent('projectStatusChanged', event.payload)
        })
        this.unlisteners.push(unlisten)
      } catch (error) {
        console.warn('Failed to listen for project:statusChanged:', error)
      }
    })()
    return this.initializePromise
  }

  async getInfo(): Promise<ProjectInfo> {
    return normalizeProjectInfo(await invoke('get_project_info'))
  }

  async getSettings(): Promise<ProjectSettings> {
    return normalizeProjectSettings(await invoke('get_project_settings'))
  }

  async saveSettings(input: ProjectSettingsInput): Promise<ProjectSettings> {
    return normalizeProjectSettings(await invoke('save_project_settings', { input }))
  }

  async clearRecent(): Promise<ProjectSettings> {
    return normalizeProjectSettings(await invoke('clear_recent_projects'))
  }

  async previewTempProjectName(template: string): Promise<string> {
    return invoke<string>('preview_temp_project_name', { template })
  }

  async peekProjectFile(path: string): Promise<ProjectFilePeek> {
    return normalizeProjectFilePeek(await invoke('peek_project_file', { path }))
  }

  async openProject(path: string): Promise<ProjectInfo> {
    return normalizeProjectInfo(await invoke('open_project', { path }))
  }

  async createProject(input: CreateProjectInput): Promise<ProjectInfo> {
    return normalizeProjectInfo(await invoke('create_project', { input }))
  }

  async saveProject(): Promise<ProjectInfo> {
    return normalizeProjectInfo(await invoke('save_project'))
  }

  async saveProjectAs(path: string): Promise<ProjectInfo> {
    return normalizeProjectInfo(await invoke('save_project_as', { input: { path } }))
  }

  async pinProjectConfigs(): Promise<ProjectInfo> {
    return normalizeProjectInfo(await invoke('pin_project_configs'))
  }

  async getRepeaterState(): Promise<unknown | null> {
    return invoke<unknown | null>('get_repeater_state')
  }

  async saveRepeaterState(data: unknown): Promise<void> {
    return invoke<void>('save_repeater_state', { data })
  }

  async getHighlightsState(): Promise<unknown | null> {
    return invoke<unknown | null>('get_highlights_state')
  }

  async saveHighlightsState(data: unknown): Promise<void> {
    return invoke<void>('save_highlights_state', { data })
  }

  async getBookmarksState(): Promise<unknown | null> {
    return invoke<unknown | null>('get_bookmarks_state')
  }

  async saveBookmarksState(data: unknown): Promise<void> {
    return invoke<void>('save_bookmarks_state', { data })
  }

  async pickDirectory(): Promise<string> {
    return invoke<string>('pick_directory')
  }

  onStatus(callback: ProjectEventCallback): void {
    this.addEventListener('projectStatusChanged', callback)
  }

  private addEventListener(event: string, callback: ProjectEventCallback): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, [])
    }
    this.eventListeners.get(event)!.push(callback)
  }

  private emitEvent(event: string, data: ProjectStatusEvent): void {
    for (const callback of this.eventListeners.get(event) || []) {
      try {
        callback(data)
      } catch (error) {
        console.error(`Error in project event listener for ${event}:`, error)
      }
    }
  }
}

export const projectTauriApi = new ProjectTauriApiService()
