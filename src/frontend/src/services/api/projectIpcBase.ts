import type {
  CreateProjectInput,
  ProjectFilePeek,
  ProjectInfo,
  ProjectSettings,
  ProjectSettingsInput,
  ProjectStatusEvent
} from './projectTypes'
import { MobileIpcApiBase } from './mobileIpcBase'
import type { InterceptConfig } from './interceptTypes'
import { i18n } from '@/i18n'

export abstract class ProjectIpcApiBase extends MobileIpcApiBase {
  getProjectInfo(): Promise<ProjectInfo> {
    return this.ipcCall('project.info', () => this.projectCall('getProjectInfo'))
  }

  getProjectSettings(): Promise<ProjectSettings> {
    return this.ipcCall('project.settings', () => this.projectCall('getProjectSettings'))
  }

  saveProjectSettings(input: ProjectSettingsInput): Promise<ProjectSettings> {
    return this.ipcCall('project.saveSettings', () =>
      this.projectCall('saveProjectSettings', input)
    )
  }

  clearRecentProjects(): Promise<ProjectSettings> {
    return this.ipcCall('project.clearRecent', () => this.projectCall('clearRecentProjects'))
  }

  getInterceptConfig(): Promise<InterceptConfig> {
    return this.ipcCall('intercept.config', () => this.projectCall('getInterceptConfig'))
  }

  setInterceptConfig(config: InterceptConfig): Promise<InterceptConfig> {
    return this.ipcCall('intercept.setConfig', () => {
      const adapter = this.adapterOf()
      if (!adapter.setInterceptConfig) {
        throw new Error(i18n.global.t('proxy.intercept.errors.readOnlyBridge'))
      }
      return adapter.setInterceptConfig(config)
    })
  }

  previewTempProjectName(template: string): Promise<string> {
    return this.ipcCall('project.previewName', () =>
      this.projectCall('previewTempProjectName', template)
    )
  }

  peekProjectFile(path: string): Promise<ProjectFilePeek> {
    return this.ipcCall('project.peek', () => this.projectCall('peekProjectFile', path))
  }

  openProject(path: string): Promise<ProjectInfo> {
    return this.ipcCall('project.open', () => this.projectCall('openProject', path))
  }

  createProject(input: CreateProjectInput): Promise<ProjectInfo> {
    return this.ipcCall('project.create', () => this.projectCall('createProject', input))
  }

  saveProject(): Promise<ProjectInfo> {
    return this.ipcCall('project.save', () => this.projectCall('saveProject'))
  }

  saveProjectAs(path: string): Promise<ProjectInfo> {
    return this.ipcCall('project.saveAs', () => this.projectCall('saveProjectAs', path))
  }

  pinProjectConfigs(): Promise<ProjectInfo> {
    return this.ipcCall('project.pinConfigs', () => this.projectCall('pinProjectConfigs'))
  }

  getRepeaterState(): Promise<unknown | null> {
    return this.ipcCall('project.repeaterState', () => this.projectCall('getRepeaterState'))
  }

  saveRepeaterState(data: unknown): Promise<void> {
    return this.ipcCall('project.saveRepeaterState', () =>
      this.projectCall('saveRepeaterState', data)
    )
  }

  getHighlightsState(): Promise<unknown | null> {
    return this.ipcCall('project.highlightsState', () => this.projectCall('getHighlightsState'))
  }

  saveHighlightsState(data: unknown): Promise<void> {
    return this.ipcCall('project.saveHighlightsState', () =>
      this.projectCall('saveHighlightsState', data)
    )
  }

  getBookmarksState(): Promise<unknown | null> {
    return this.ipcCall('project.bookmarksState', () => this.projectCall('getBookmarksState'))
  }

  saveBookmarksState(data: unknown): Promise<void> {
    return this.ipcCall('project.saveBookmarksState', () =>
      this.projectCall('saveBookmarksState', data)
    )
  }

  pickDirectory(): Promise<string> {
    return this.ipcCall('project.pickDirectory', () => this.projectCall('pickDirectory'))
  }

  chooseSavePath(
    defaultFilename: string,
    filters?: Array<{ name: string; extensions: string[] }>
  ): Promise<string> {
    return this.ipcCall('project.chooseSavePath', async () => {
      const adapter = this.adapterOf() as unknown as {
        saveFile?: (data: string, options?: unknown) => Promise<string>
      }
      if (!adapter.saveFile) throw new Error(i18n.global.t('common.api.noSavePath'))
      return adapter.saveFile('', { defaultPath: defaultFilename, filters })
    })
  }

  onProjectStatusChanged(callback: (data: ProjectStatusEvent) => void): void {
    const adapter = this.adapterOf() as unknown as {
      onProjectStatusChanged?: (callback: (data: ProjectStatusEvent) => void) => void
    }
    adapter.onProjectStatusChanged?.(callback)
  }

  private projectCall<T>(method: string, ...args: unknown[]): Promise<T> {
    const adapter = this.adapterOf() as unknown as Record<string, unknown>
    const fn = adapter[method]
    if (typeof fn !== 'function') {
      throw new Error(i18n.global.t('common.api.noProjectOp', { method }))
    }
    return (fn as (...callArgs: unknown[]) => Promise<T>).apply(adapter, args)
  }
}
