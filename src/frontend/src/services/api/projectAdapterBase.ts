import { projectTauriApi } from './projectTauriApi'
import { interceptTauriApi } from './interceptTauriApi'
import type { InterceptConfig } from './interceptTypes'
import type {
  CreateProjectInput,
  ProjectFilePeek,
  ProjectInfo,
  ProjectSettings,
  ProjectSettingsInput,
  ProjectStatusEvent
} from './projectTypes'
import { IntruderAdapterBase } from './intruderAdapterBase'

export class ProjectAdapterBase extends IntruderAdapterBase {
  getInterceptConfig(): Promise<InterceptConfig> {
    return interceptTauriApi.getConfig()
  }

  setInterceptConfig(config: InterceptConfig): Promise<InterceptConfig> {
    return interceptTauriApi.setConfig(config)
  }
  getProjectInfo(): Promise<ProjectInfo> {
    return projectTauriApi.getInfo()
  }

  getProjectSettings(): Promise<ProjectSettings> {
    return projectTauriApi.getSettings()
  }

  saveProjectSettings(input: ProjectSettingsInput): Promise<ProjectSettings> {
    return projectTauriApi.saveSettings(input)
  }

  clearRecentProjects(): Promise<ProjectSettings> {
    return projectTauriApi.clearRecent()
  }

  previewTempProjectName(template: string): Promise<string> {
    return projectTauriApi.previewTempProjectName(template)
  }

  peekProjectFile(path: string): Promise<ProjectFilePeek> {
    return projectTauriApi.peekProjectFile(path)
  }

  openProject(path: string): Promise<ProjectInfo> {
    return projectTauriApi.openProject(path)
  }

  createProject(input: CreateProjectInput): Promise<ProjectInfo> {
    return projectTauriApi.createProject(input)
  }

  saveProject(): Promise<ProjectInfo> {
    return projectTauriApi.saveProject()
  }

  saveProjectAs(path: string): Promise<ProjectInfo> {
    return projectTauriApi.saveProjectAs(path)
  }

  pinProjectConfigs(): Promise<ProjectInfo> {
    return projectTauriApi.pinProjectConfigs()
  }

  getRepeaterState(): Promise<unknown | null> {
    return projectTauriApi.getRepeaterState()
  }

  saveRepeaterState(data: unknown): Promise<void> {
    return projectTauriApi.saveRepeaterState(data)
  }

  getHighlightsState(): Promise<unknown | null> {
    return projectTauriApi.getHighlightsState()
  }

  saveHighlightsState(data: unknown): Promise<void> {
    return projectTauriApi.saveHighlightsState(data)
  }

  getBookmarksState(): Promise<unknown | null> {
    return projectTauriApi.getBookmarksState()
  }

  saveBookmarksState(data: unknown): Promise<void> {
    return projectTauriApi.saveBookmarksState(data)
  }

  pickDirectory(): Promise<string> {
    return projectTauriApi.pickDirectory()
  }

  onProjectStatusChanged(callback: (data: ProjectStatusEvent) => void): void {
    projectTauriApi.onStatus(callback)
  }
}
