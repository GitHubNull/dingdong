import type { PipelineInjectRunInput, PipelineTestRunInput } from './pipelineTauriApi'
import type {
  PipelineConfig,
  PipelineDebugPayload,
  PipelineImportOutcome,
  PipelineManualRunInput,
  PipelineManualRunResult,
  PipelineScript,
  PipelineTestRunResult
} from './pipelineTypes'
import type { PipelineTracePayload } from './pipelineTraceTypes'
import { EnvironmentIpcApiBase } from './environmentIpcBase'
import { i18n } from '@/i18n'

export abstract class PipelineIpcApiBase extends EnvironmentIpcApiBase {
  pipelineValidate(config: PipelineConfig): Promise<null> {
    return this.pipelineCall('pipeline.validate', 'pipelineValidate', config)
  }

  pipelineTestRun(input: PipelineTestRunInput): Promise<PipelineTestRunResult> {
    return this.pipelineCall('pipeline.testRun', 'pipelineTestRun', input)
  }

  pipelineInjectRun(input: PipelineInjectRunInput): Promise<PipelineTestRunResult> {
    return this.pipelineCall('pipeline.injectRun', 'pipelineInjectRun', input)
  }

  pipelineManualRun(input: PipelineManualRunInput): Promise<PipelineManualRunResult> {
    return this.pipelineCall('pipeline.manualRun', 'pipelineManualRun', input)
  }

  pipelineExportYaml(
    config: PipelineConfig,
    kind: 'graph' | 'config',
    graphId?: string | null
  ): Promise<string> {
    return this.pipelineCall('pipeline.exportYaml', 'pipelineExportYaml', config, kind, graphId ?? null)
  }

  pipelineImportYaml(
    yaml: string,
    current: PipelineConfig,
    mode: 'merge' | 'replace' = 'merge'
  ): Promise<PipelineImportOutcome> {
    return this.pipelineCall('pipeline.importYaml', 'pipelineImportYaml', yaml, current, mode)
  }

  pipelineCompileScript(script: PipelineScript): Promise<null> {
    return this.pipelineCall('pipeline.compileScript', 'pipelineCompileScript', script)
  }

  pipelineGoAvailable(): Promise<boolean> {
    return this.pipelineCall('pipeline.goAvailable', 'pipelineGoAvailable')
  }

  pipelineSetTrace(enabled: boolean): Promise<boolean> {
    return this.pipelineCall('pipeline.setTrace', 'pipelineSetTrace', enabled)
  }

  onPipelineDebug(callback: (data: PipelineDebugPayload) => void): void {
    this.adapterOf().on('pipelineDebug', callback)
  }

  onPipelineTrace(callback: (data: PipelineTracePayload) => void): void {
    this.adapterOf().on('pipelineTrace', callback)
  }

  private pipelineCall<T>(operation: string, method: string, ...args: unknown[]): Promise<T> {
    return this.ipcCall(operation, () => {
      const adapter = this.adapterOf() as unknown as Record<string, unknown>
      const fn = adapter[method]
      if (typeof fn !== 'function') {
        throw new Error(i18n.global.t('pipeline.api.noPipelineOp', { method }))
      }
      return (fn as (...callArgs: unknown[]) => Promise<T>).apply(adapter, args)
    })
  }
}
