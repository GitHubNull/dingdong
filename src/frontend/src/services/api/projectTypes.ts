export interface ProjectInfo {
  id: string
  name: string
  description: string
  client: string
  operator: string
  tags: string[]
  temporary: boolean
  path: string
  formatVersion: number
  schemaVersion: number
  appVersion: string
  revision: number
  startTime: string
  updatedAt: string
  lastOpenedAt: string | null
  dirty: boolean
  saving: boolean
  lastSavedAt: string | null
  warning: string | null
  configFiles: string[]
}

export interface RecentProject {
  path: string
  name: string
  temporary: boolean
  lastOpenedAt: string
}

export interface ProjectFilePeek {
  path: string
  name: string
  description: string
  client: string
  operator: string
  tags: string[]
  temporary: boolean
  startTime: string
  updatedAt: string
  lastOpenedAt: string | null
  revision: number
  formatVersion: number
  schemaVersion: number
  appVersion: string
  fileSizeBytes: number | null
  fileModifiedAt: string | null
  error: string | null
}

export interface ProjectSettings {
  temporaryProjectDir: string
  defaultTemporaryProjectDir: string
  effectiveTemporaryProjectDir: string
  temporaryProjectNameTemplate: string
  previewName: string
  autosaveIntervalSeconds: number
  backupEnabled: boolean
  backupIntervalSeconds: number
  recentProjects: RecentProject[]
  recentProjectsDisplayLimit: number
}

export interface ProjectSettingsInput {
  temporaryProjectDir?: string
  temporaryProjectNameTemplate?: string
  backupEnabled?: boolean
  backupIntervalSeconds?: number
  recentProjectsDisplayLimit?: number
}

export interface CreateProjectInput {
  name: string
  description?: string
  client?: string
  operator?: string
  path: string
}

export interface ProjectStatusEvent {
  dirty: boolean
  saving: boolean
  lastSavedAt: string | null
  revision: number
  updatedAt: string
  path: string
  temporary: boolean
  error: string | null
  operation?: string | null
  stage?: string | null
  progress?: number | null
}

export interface ProjectOperationState {
  operation: string
  stage: string
  progress: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export function normalizeProjectInfo(raw: unknown): ProjectInfo {
  const value = isRecord(raw) ? raw : {}
  return {
    id: String(value.id ?? ''),
    name: String(value.name ?? ''),
    description: String(value.description ?? ''),
    client: String(value.client ?? ''),
    operator: String(value.operator ?? ''),
    tags: Array.isArray(value.tags) ? value.tags.map(String) : [],
    temporary: Boolean(value.temporary),
    path: String(value.path ?? ''),
    formatVersion: Number(value.formatVersion ?? 0),
    schemaVersion: Number(value.schemaVersion ?? 0),
    appVersion: String(value.appVersion ?? ''),
    revision: Number(value.revision ?? 0),
    startTime: String(value.startTime ?? ''),
    updatedAt: String(value.updatedAt ?? ''),
    lastOpenedAt: typeof value.lastOpenedAt === 'string' ? value.lastOpenedAt : null,
    dirty: Boolean(value.dirty),
    saving: Boolean(value.saving),
    lastSavedAt: typeof value.lastSavedAt === 'string' ? value.lastSavedAt : null,
    warning: typeof value.warning === 'string' ? value.warning : null,
    configFiles: Array.isArray(value.configFiles) ? value.configFiles.map(String) : []
  }
}

export function normalizeProjectFilePeek(raw: unknown): ProjectFilePeek {
  const value = isRecord(raw) ? raw : {}
  return {
    path: String(value.path ?? ''),
    name: String(value.name ?? ''),
    description: String(value.description ?? ''),
    client: String(value.client ?? ''),
    operator: String(value.operator ?? ''),
    tags: Array.isArray(value.tags) ? value.tags.map(String) : [],
    temporary: Boolean(value.temporary),
    startTime: String(value.startTime ?? ''),
    updatedAt: String(value.updatedAt ?? ''),
    lastOpenedAt: typeof value.lastOpenedAt === 'string' ? value.lastOpenedAt : null,
    revision: Number(value.revision ?? 0),
    formatVersion: Number(value.formatVersion ?? 0),
    schemaVersion: Number(value.schemaVersion ?? 0),
    appVersion: String(value.appVersion ?? ''),
    fileSizeBytes: typeof value.fileSizeBytes === 'number' ? value.fileSizeBytes : null,
    fileModifiedAt:
      typeof value.fileModifiedAt === 'string' ? value.fileModifiedAt : null,
    error: typeof value.error === 'string' ? value.error : null
  }
}

export function normalizeProjectSettings(raw: unknown): ProjectSettings {
  const value = isRecord(raw) ? raw : {}
  const recent = Array.isArray(value.recentProjects) ? value.recentProjects : []
  return {
    temporaryProjectDir: String(value.temporaryProjectDir ?? ''),
    defaultTemporaryProjectDir: String(value.defaultTemporaryProjectDir ?? ''),
    effectiveTemporaryProjectDir: String(value.effectiveTemporaryProjectDir ?? ''),
    temporaryProjectNameTemplate: String(value.temporaryProjectNameTemplate ?? ''),
    previewName: String(value.previewName ?? ''),
    autosaveIntervalSeconds: Number(value.autosaveIntervalSeconds ?? 60),
    backupEnabled: value.backupEnabled === undefined ? true : Boolean(value.backupEnabled),
    backupIntervalSeconds: Number(value.backupIntervalSeconds ?? 900),
    recentProjects: recent
      .filter(isRecord)
      .map((item) => ({
        path: String(item.path ?? ''),
        name: String(item.name ?? ''),
        temporary: Boolean(item.temporary),
        lastOpenedAt: String(item.lastOpenedAt ?? '')
      })),
    recentProjectsDisplayLimit: Number(value.recentProjectsDisplayLimit ?? 9)
  }
}
