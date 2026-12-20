import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

import type {
  PipelineConfig,
  PipelineDebugPayload,
  PipelineGraph,
  PipelineImportOutcome,
  PipelineManualRunInput,
  PipelineManualRunResult,
  PipelineScript,
  PipelineTestRunResult
} from './pipelineTypes'
import type { PipelineTracePayload } from './pipelineTraceTypes'

export interface PipelineTestRunInput {
  graph: PipelineGraph
  /** 草稿脚本库（未保存的 Go 脚本也能试算）；缺省后端回退已保存配置。 */
  scripts?: PipelineScript[]
  direction: 'request' | 'response'
  method: string
  url: string
  statusCode: number
  headers: Record<string, string>
  bodyBase64: string
}

export interface PipelineInjectRunInput {
  graph: PipelineGraph
  nodeId: string
  /** 草稿脚本库（未保存的 Go 脚本也能触发）；缺省后端回退已保存配置。 */
  scripts?: PipelineScript[]
}

class PipelineTauriApiService {
  private debugListeners: Array<(_payload: PipelineDebugPayload) => void> = []
  private traceListeners: Array<(_payload: PipelineTracePayload) => void> = []
  private initializePromise: Promise<void> | null = null

  async initialize(): Promise<void> {
    if (this.initializePromise) {
      return this.initializePromise
    }
    this.initializePromise = (async () => {
      try {
        await listen<PipelineDebugPayload>('pipeline:debug', (event) => {
          for (const callback of this.debugListeners) {
            try {
              callback(event.payload)
            } catch (error) {
              console.error('Error in pipeline debug listener:', error)
            }
          }
        })
        await listen<PipelineTracePayload>('pipeline:trace', (event) => {
          for (const callback of this.traceListeners) {
            try {
              callback(event.payload)
            } catch (error) {
              console.error('Error in pipeline trace listener:', error)
            }
          }
        })
      } catch (error) {
        console.warn('Failed to listen for pipeline:debug:', error)
      }
    })()
    return this.initializePromise
  }

  onDebug(callback: (data: PipelineDebugPayload) => void): void {
    this.debugListeners.push(callback)
    void this.initialize()
  }

  onTrace(callback: (data: PipelineTracePayload) => void): void {
    this.traceListeners.push(callback)
    void this.initialize()
  }

  async setTrace(enabled: boolean): Promise<boolean> {
    return invoke<boolean>('pipeline_set_trace', { enabled })
  }

  async validate(config: PipelineConfig): Promise<null> {
    return invoke<null>('pipeline_validate', { config })
  }

  async testRun(input: PipelineTestRunInput): Promise<PipelineTestRunResult> {
    return invoke<PipelineTestRunResult>('pipeline_test_run', { input })
  }

  async injectRun(input: PipelineInjectRunInput): Promise<PipelineTestRunResult> {
    return invoke<PipelineTestRunResult>('pipeline_inject_run', { input })
  }

  async manualRun(input: PipelineManualRunInput): Promise<PipelineManualRunResult> {
    return invoke<PipelineManualRunResult>('pipeline_manual_run', { input })
  }

  async exportYaml(
    config: PipelineConfig,
    kind: 'graph' | 'config',
    graphId?: string | null
  ): Promise<string> {
    return invoke<string>('pipeline_export_yaml', { config, kind, graphId: graphId ?? null })
  }

  async importYaml(
    yaml: string,
    current: PipelineConfig,
    mode: 'merge' | 'replace' = 'merge'
  ): Promise<PipelineImportOutcome> {
    return invoke<PipelineImportOutcome>('pipeline_import_yaml', { yaml, current, mode })
  }

  async compileScript(script: PipelineScript): Promise<null> {
    return invoke<null>('pipeline_compile_script', { script })
  }

  async goAvailable(): Promise<boolean> {
    return invoke<boolean>('pipeline_go_available')
  }
}

export const pipelineTauriApi = new PipelineTauriApiService()

export type { UnlistenFn }
