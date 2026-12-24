import type {
  CreateProjectInput,
  ProjectFilePeek,
  ProjectInfo,
  ProjectSettings,
  ProjectSettingsInput,
  ProjectStatusEvent
} from './projectTypes'
import { IntruderWebDebugBase } from './intruderWebDebugBase'
import type { InterceptConfig } from './interceptTypes'

const WRITE_OPS = '调试桥仅支持工程信息只读查看，工程保存/切换请使用桌面窗口'

/**
 * 调试桥只转发工程信息/设置/Repeater 状态读取；
 * 保存、打开、新建等写操作按项目政策排除。
 */
export abstract class ProjectWebDebugBase extends IntruderWebDebugBase {
  async getProjectInfo(): Promise<ProjectInfo> {
    return this.wsTransport().invoke('get_project_info')
  }

  async getProjectSettings(): Promise<ProjectSettings> {
    return this.wsTransport().invoke('get_project_settings')
  }

  async previewTempProjectName(template: string): Promise<string> {
    return this.wsTransport().invoke('preview_temp_project_name', { template })
  }

  async peekProjectFile(path: string): Promise<ProjectFilePeek> {
    return this.wsTransport().invoke('peek_project_file', { path })
  }

  async getRepeaterState(): Promise<unknown | null> {
    return this.wsTransport().invoke('get_repeater_state')
  }

  async getHighlightsState(): Promise<unknown | null> {
    return this.wsTransport().invoke('get_highlights_state')
  }

  async getBookmarksState(): Promise<unknown | null> {
    return this.wsTransport().invoke('get_bookmarks_state')
  }

  async getInterceptConfig(): Promise<InterceptConfig> {
    return this.wsTransport().invoke('get_intercept_config')
  }

  setInterceptConfig(_config: InterceptConfig): Promise<InterceptConfig> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  saveProjectSettings(_input: ProjectSettingsInput): Promise<ProjectSettings> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  clearRecentProjects(): Promise<ProjectSettings> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  openProject(_path: string): Promise<ProjectInfo> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  createProject(_input: CreateProjectInput): Promise<ProjectInfo> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  saveProject(): Promise<ProjectInfo> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  saveProjectAs(_path: string): Promise<ProjectInfo> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  pinProjectConfigs(): Promise<ProjectInfo> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  saveRepeaterState(_data: unknown): Promise<void> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  saveHighlightsState(_data: unknown): Promise<void> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  saveBookmarksState(_data: unknown): Promise<void> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  pickDirectory(): Promise<string> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  onProjectStatusChanged(_callback: (data: ProjectStatusEvent) => void): void {
    // 调试桥不转发 project:statusChanged。
  }
}
