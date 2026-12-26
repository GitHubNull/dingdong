/** CLI 接入设置与运行期快照类型（与后端 commands/cli.rs 对齐）。 */

export interface CliRuntimeSnapshot {
  running: boolean
  boundAddr: string | null
  error: string | null
  enabled: boolean
  /** 'default' | 'config' | 'env' | 'legacy_web_debug' */
  enabledSource: string
  effectiveHost: string
  effectivePort: number
  remoteEnabled: boolean
  /** 'dev' | 'release' */
  buildProfile: string
  envOverride: boolean
}

export interface CliSettingsView {
  enabled: boolean
  listenHost: string
  listenPort: number
  remoteEnabled: boolean
  tokenSet: boolean
  tokenMasked: string
  runtime: CliRuntimeSnapshot
}

export interface CliSettingsInput {
  enabled: boolean
  listenHost: string
  listenPort: number
  remoteEnabled: boolean
}

export interface GenerateCliTokenResult {
  token: string
  settings: CliSettingsView
}
