import type {
  FileFilter,
  FilterMatchValidation,
  FilterResult,
  FilterScript,
  MatchFilterPayload,
  ProxyListenerConfig,
  RequestFilterOperationConfig,
  RequestItem,
  ScopeConfig,
  ScopeRule,
  TextShotRenderRequest
} from './apiTypes'
import type { SiteMapHost, SiteMapRequest } from './sitemapTypes'
import type { StartupCompletion, StartupInitProgress, StartupSnapshot } from './startupTypes'
import type { InterceptConfig } from './interceptTypes'
import type { LogPage, LogQueryParams, LogRecordingStatus, LogSettings } from './logTypes'
import type { WebSocketMessage, WsFrameFeedPage, WsFrameFeedQuery, WsSession, WsStats } from './wsTypes'
import type { TrafficConfig, TrafficPage } from './trafficTypes'
import type {
  ProxyAutoConfig,
  ProxyAutoTestInput,
  ProxyAutoTestOutput
} from './proxyAutoTypes'
import type {
  ScopedKind,
  ScopedSettingsDto,
  SettingsExportResult,
  SettingsExportScope,
  SettingsImportResult,
  SettingsScope,
  ShortcutsData,
  UiSettings
} from './settingsTypes'
import type { AdbInstallResult, ProxyQrPayload } from './mobileTypes'
import type { IntruderRunConfig } from './intruderTypes'
import type { HammerStartParams, HammerStatusPayload, HammerTemplate } from './hammerTypes'
import type { MockConfig, MockScriptTestRequest, MockScriptTestResult } from './mockTypes'
import type {
  ConnectionsSection,
  DnsSection,
  HttpSection,
  NetworkConfigDto,
  NetworkSaveResult,
  TlsSection
} from './networkTypes'
import type {
  PluginInfo,
  PluginOutputPage,
  PluginPassiveResult,
  PluginSourceView,
  PluginUiBundle
} from './pluginTypes'
import type { CliSettingsInput, CliSettingsView, GenerateCliTokenResult } from './cliTypes'

/**
 * 通信适配器接口 - 统一不同环境下的通信方式
 * 
 * 职责：
 * - 定义统一的通信接口
 * - 抽象底层通信细节
 * - 支持事件监听和数据传输
 */
export interface CommunicationAdapter {
  // 连接管理
  connect(): Promise<void>
  disconnect(): void
  isConnected(): boolean
  
  // 代理控制
  startProxy(port?: number): Promise<any>
  stopProxy(): Promise<any>
  getProxyStatus(): Promise<any>
  restartProxy(port?: number): Promise<any>
  getProxyConfig(): Promise<any>
  saveProxyListeners(listeners: ProxyListenerConfig[]): Promise<any>
  
  // 请求管理
  getRequests(options?: any): Promise<RequestItem[]>
  getRequest(id: string): Promise<any>
  deleteRequests(ids: string[]): Promise<any>
  clearRequests(): Promise<any>
  filterRequests(operationId: string, ids: string[], config: RequestFilterOperationConfig): Promise<FilterResult>
  cancelRequestFilter(operationId: string): Promise<any>

  validateFilterMatchConfig(matchConfig: MatchFilterPayload): Promise<FilterMatchValidation>

  getScope(): Promise<ScopeConfig>
  saveScope(config: ScopeConfig): Promise<ScopeConfig>
  scopeParseRulesYaml(yaml: string, kind: string): Promise<ScopeRule[]>
  getFilterScriptLibrary(): Promise<FilterScript[]>
  upsertFilterScript(script: FilterScript): Promise<FilterScript>
  setFilterScriptEnabled(id: string, enabled: boolean): Promise<FilterScript[]>
  deleteFilterScript(id: string): Promise<boolean>
  loadFilterScriptFile(path: string): Promise<FilterScript>
  readClipboardText(): Promise<string>
  readTextFile(path: string): Promise<string>
  
  // 拦截控制
  enableIntercept(): Promise<any>
  disableIntercept(): Promise<any>
  forwardRequest(requestId: string, bodyDecoded?: boolean): Promise<any>
  dropRequest(requestId: string): Promise<any>
  modifyRequest(requestId: string, modifications: any): Promise<any>

  // 插件管理
  listPlugins?(): Promise<PluginInfo[]>
  addPlugin?(path: string): Promise<PluginInfo>
  removePlugin?(id: string): Promise<boolean>
  setPluginEnabled?(id: string, enabled: boolean): Promise<PluginInfo[]>
  setPluginPriority?(id: string, priority: number): Promise<PluginInfo[]>
  reloadPlugin?(id: string): Promise<PluginInfo>
  getPluginOutput?(id: string, cursor?: number): Promise<PluginOutputPage>
  clearPluginOutput?(id: string): Promise<void>
  getPluginSource?(id: string): Promise<PluginSourceView>
  getPluginConfig?(id: string): Promise<Record<string, unknown>>
  setPluginConfig?(id: string, config: Record<string, unknown>): Promise<void>
  callPluginAction?(id: string, action: string, payload?: unknown): Promise<unknown>
  sendRequestToPlugin?(id: string, action: string, requestId: number): Promise<unknown>
  getPluginUi?(id: string): Promise<PluginUiBundle>
  runPluginPassive?(id: string, ids: number[]): Promise<PluginPassiveResult>
  logPluginUiMessage?(id: string, message: string): Promise<void>
  
  // 重放功能
  replayRequest(request: any, config?: any): Promise<any>
  replayRequestWithConfig(request: any, config: any): Promise<any>

  // 入侵器（批量变体攻击）
  intruderRun(config: IntruderRunConfig): Promise<void>
  intruderPause(attackId: string): Promise<void>
  intruderResume(attackId: string): Promise<void>
  intruderStop(attackId: string): Promise<void>

  // 并发测试（高并发触发式安全测试）
  listHammerTemplates(): Promise<HammerTemplate[]>
  validateHammerScript(scriptText: string): Promise<void>
  startHammer(params: HammerStartParams): Promise<void>
  stopHammer(): Promise<void>
  hammerStatus(): Promise<HammerStatusPayload>
  
  // 拦截状态和批量操作
  getInterceptStatus(): Promise<{ enabled: boolean }>
  forwardAllRequests(): Promise<any>
  dropAllRequests(): Promise<any>
  resetSequenceNumbers(): Promise<void>
  
  // 统计信息
  getStatistics(): Promise<any>

  // 通用调用方法 - 用于兼容多种IPC调用方式
  call(method: string, params?: any): Promise<any>
  
  // 拦截配置和队列管理
  getInterceptConfig(): Promise<InterceptConfig>
  getInterceptQueue(): Promise<any[]>

  // 请求元数据更新（备注、颜色标记等，可选实现）
  updateRequestMetadata?(requestId: string, metadata: { note?: string; color?: string }): Promise<any>
  
  // 重放历史管理
  getReplayHistory(params?: any): Promise<any[]>

  listSiteMap?(): Promise<SiteMapHost[]>

  listSiteMapRequests?(host: string, pathPrefix?: string, limit?: number): Promise<SiteMapRequest[]>

  // WebSocket 抓包历史（可选实现）
  getWebsocketSessions?(limit?: number, offset?: number): Promise<WsSession[]>
  getWebsocketFrames?(sessionId: number, direction?: string, frameType?: string, limit?: number, offset?: number): Promise<WebSocketMessage[]>
  getWebsocketFrameFeed?(query: WsFrameFeedQuery): Promise<WsFrameFeedPage>
  getWebsocketFrame?(id: number): Promise<WebSocketMessage | null>
  getWebsocketStats?(): Promise<WsStats>
  clearWebsocketHistory?(): Promise<void>

  // 日志（可选实现）
  getLogSettings?(): Promise<LogSettings>
  saveLogSettings?(settings: Partial<LogSettings>): Promise<LogSettings>
  setLogRecording?(recording: boolean, durationMinutes: number | null): Promise<LogRecordingStatus>
  getLogRecordingStatus?(): Promise<LogRecordingStatus>
  getLogs?(params: LogQueryParams): Promise<LogPage>
  clearLogs?(): Promise<void>

  // 流量日志（可选实现）
  getTrafficConfig?(): Promise<TrafficConfig>
  saveTrafficConfig?(config: TrafficConfig): Promise<TrafficConfig>
  setTrafficRecording?(recording: boolean): Promise<TrafficConfig>
  getTrafficRequests?(beforeId?: number | null, limit?: number): Promise<TrafficPage>
  removeTrafficEntries?(ids: string[]): Promise<number>
  clearTraffic?(): Promise<number>

  // 代理自动化（可选实现）
  getProxyAutoConfig?(): Promise<ProxyAutoConfig>
  setProxyAutoConfig?(config: ProxyAutoConfig): Promise<ProxyAutoConfig>
  proxyAutoTestRule?(input: ProxyAutoTestInput): Promise<ProxyAutoTestOutput>
  proxyAutoLoadFile?(path: string): Promise<ProxyAutoConfig>
  proxyAutoSaveFile?(path: string, config: ProxyAutoConfig): Promise<void>

  // 设置（可选实现；调试桥仅只读三项，写操作被适配器拒绝）
  getStartupInitState?(): Promise<StartupSnapshot>
  notifyStartupInitState?(payload: StartupInitProgress): Promise<void>
  finishStartupSplash?(payload: StartupCompletion): Promise<void>
  listenStartupInit?(callback: (payload: StartupInitProgress) => void): Promise<() => void>
  listenStartupFinished?(callback: (payload: StartupCompletion) => void): Promise<() => void>
  getUiSettings?(): Promise<UiSettings>
  saveUiSettings?(settings: UiSettings): Promise<UiSettings>
  getShortcuts?(): Promise<ShortcutsData>
  saveShortcuts?(data: ShortcutsData): Promise<ShortcutsData>
  getScopedSettings?(kind: ScopedKind): Promise<ScopedSettingsDto>
  saveScopedSettings?(kind: ScopedKind, scope: SettingsScope, config: unknown): Promise<ScopedSettingsDto>
  clearScopedProject?(kind: ScopedKind): Promise<ScopedSettingsDto>
  exportSettings?(path: string, scope: SettingsExportScope): Promise<SettingsExportResult>
  pickSettingsSavePath?(defaultFilename: string): Promise<string>
  importSettings?(path: string): Promise<SettingsImportResult>

  // CLI 接入设置（可选实现；调试桥不暴露）
  getCliSettings?(): Promise<CliSettingsView>
  saveCliSettings?(settings: CliSettingsInput): Promise<CliSettingsView>
  generateCliToken?(): Promise<GenerateCliTokenResult>
  getCliToken?(): Promise<string>

  // 事件监听
  on(event: string, callback: Function): void
  off(event: string, callback?: Function): void
  
  // 窗口和应用控制（仅Electron）
  minimizeWindow?(): Promise<boolean>
  maximizeWindow?(): Promise<boolean>
  closeWindow?(): Promise<boolean>
  quitApp?(): Promise<boolean>
  restartApp?(): Promise<boolean>
  getAppVersion?(): Promise<string>
  
  // 文件操作（仅Electron）
  openFile?(options?: { filters?: FileFilter[] }): Promise<string[]>
  saveFile?(data: string, options?: any): Promise<string>
  exportFile?(data: any, format: string): Promise<string>

  // 二进制导出与图片剪贴板（可选实现）
  saveBinaryFile?(data: Uint8Array, options: { defaultPath: string; filters?: FileFilter[] }): Promise<string>
  copyImageToClipboard?(png: Uint8Array): Promise<void>
  stitchPngChunks?(chunks: Uint8Array[]): Promise<Uint8Array>
  renderTextShotFile?(path: string, request: TextShotRenderRequest): Promise<void>
  renderTextShotClipboard?(request: TextShotRenderRequest): Promise<void>
  
  // 系统信息（仅Electron）
  getSystemInfo?(): Promise<any>
  backupData?(path?: string): Promise<any>
  restoreData?(path: string): Promise<any>

  // 证书管理（Tauri）
  getCACertificateInfo?(): Promise<any>
  installCACertificate?(): Promise<any>
  openUrl?(url: string): Promise<void>

  // 移动端扫码配置（可选实现）
  getLanAddresses?(): Promise<string[]>
  getProxyQrPayload?(): Promise<ProxyQrPayload>
  regenerateMobileNickname?(style?: string): Promise<ProxyQrPayload>
  getCaPem?(): Promise<string>
  mobileAdbInstallCa?(): Promise<AdbInstallResult>
  startMobilePairing?(): Promise<import('./mobileTypes').MobilePairingInfo>
  getMobilePairingStatus?(): Promise<import('./mobileTypes').MobilePairingStatus>
  stopMobilePairing?(): Promise<void>

  // Windows 防火墙放行（可选实现；ensure 会触发 UAC 提权）
  getFirewallStatus?(): Promise<import('./firewallTypes').FirewallStatus>
  ensureFirewallRule?(auto: boolean): Promise<import('./firewallTypes').FirewallStatus>

  // 网络设置（可选实现）
  getNetworkConfig?(): Promise<NetworkConfigDto>
  saveNetworkConnections?(connections: ConnectionsSection): Promise<NetworkSaveResult>
  saveNetworkHttp?(http: HttpSection): Promise<NetworkSaveResult>
  saveNetworkTls?(tls: TlsSection): Promise<NetworkSaveResult>
  saveNetworkDns?(dns: DnsSection): Promise<NetworkSaveResult>
  getSeenServerCertificates?(): Promise<import('./networkTypes').SeenCertSummary[]>
  getSeenServerCertificate?(id: string): Promise<import('./networkTypes').SeenCertDetail>
  respondNetworkCredentials?(challengeId: string, reply: Record<string, string> | null): Promise<void>

  // 工程管理（可选实现）
  getProjectInfo?(): Promise<import('./projectTypes').ProjectInfo>
  getProjectSettings?(): Promise<import('./projectTypes').ProjectSettings>
  saveProjectSettings?(input: import('./projectTypes').ProjectSettingsInput): Promise<import('./projectTypes').ProjectSettings>
  clearRecentProjects?(): Promise<import('./projectTypes').ProjectSettings>
  previewTempProjectName?(template: string): Promise<string>
  peekProjectFile?(path: string): Promise<import('./projectTypes').ProjectFilePeek>
  openProject?(path: string): Promise<import('./projectTypes').ProjectInfo>
  createProject?(input: import('./projectTypes').CreateProjectInput): Promise<import('./projectTypes').ProjectInfo>
  saveProject?(): Promise<import('./projectTypes').ProjectInfo>
  saveProjectAs?(path: string): Promise<import('./projectTypes').ProjectInfo>
  pinProjectConfigs?(): Promise<import('./projectTypes').ProjectInfo>
  getRepeaterState?(): Promise<unknown | null>
  saveRepeaterState?(data: unknown): Promise<void>
  getHighlightsState?(): Promise<unknown | null>
  saveHighlightsState?(data: unknown): Promise<void>
  getBookmarksState?(): Promise<unknown | null>
  saveBookmarksState?(data: unknown): Promise<void>
  pickDirectory?(): Promise<string>
  onProjectStatusChanged?(callback: (data: import('./projectTypes').ProjectStatusEvent) => void): void
  setInterceptConfig?(config: InterceptConfig): Promise<InterceptConfig>

  // Mock 规则（可选实现）
  getMockConfig?(): Promise<MockConfig>
  saveMockConfig?(config: MockConfig): Promise<MockConfig>
  loadMockScriptFile?(path: string): Promise<string>
  testMockScript?(source: string, request: MockScriptTestRequest): Promise<MockScriptTestResult>

  // 会话管理（可选实现；导入为写操作，调试桥拒绝）
  sessionParseMessage?(rawBase64: string): Promise<import('./sessionTypes').SessionParseResult>
  sessionDiffMessage?(sessionId: string, rawBase64: string): Promise<import('./sessionTypes').SessionDiffResult>
  sessionApplyToRequest?(sessionId: string, requestData: Record<string, unknown>): Promise<import('./sessionTypes').SessionApplyResult>
  sessionExportYaml?(): Promise<string>
  sessionImportYaml?(yaml: string, scope: SettingsScope): Promise<import('./sessionTypes').SessionImportOutcome>

  // 环境变量（可选实现；导入为写操作，调试桥拒绝）
  environmentExportYaml?(): Promise<string>
  environmentImportYaml?(yaml: string, scope: SettingsScope, targetEnvironmentId?: string | null): Promise<import('./environmentTypes').EnvironmentImportOutcome>
  environmentTestScript?(source: string, variable: import('./environmentTypes').EnvVariable): Promise<import('./environmentTypes').EnvironmentScriptTestResult>
  pipelineValidate?(config: import('./pipelineTypes').PipelineConfig): Promise<null>
  pipelineTestRun?(input: import('./pipelineTauriApi').PipelineTestRunInput): Promise<import('./pipelineTypes').PipelineTestRunResult>
  pipelineInjectRun?(input: import('./pipelineTauriApi').PipelineInjectRunInput): Promise<import('./pipelineTypes').PipelineTestRunResult>
  pipelineExportYaml?(config: import('./pipelineTypes').PipelineConfig, kind: 'graph' | 'config', graphId?: string | null): Promise<string>
  pipelineImportYaml?(yaml: string, current: import('./pipelineTypes').PipelineConfig, mode?: 'merge' | 'replace'): Promise<import('./pipelineTypes').PipelineImportOutcome>
  pipelineCompileScript?(script: import('./pipelineTypes').PipelineScript): Promise<null>
  pipelineGoAvailable?(): Promise<boolean>
}