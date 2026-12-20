import { EnvironmentWebDebugBase } from './environmentWebDebugBase'
import type { PipelineInjectRunInput, PipelineTestRunInput } from './pipelineTauriApi'
import type {
  PipelineConfig,
  PipelineImportOutcome,
  PipelineManualRunInput,
  PipelineManualRunResult,
  PipelineScript,
  PipelineTestRunResult
} from './pipelineTypes'

export abstract class PipelineWebDebugBase extends EnvironmentWebDebugBase {
  async pipelineValidate(config: PipelineConfig): Promise<null> {
    return this.wsTransport().invoke('pipeline_validate', { config })
  }

  async pipelineTestRun(input: PipelineTestRunInput): Promise<PipelineTestRunResult> {
    return this.wsTransport().invoke('pipeline_test_run', { input })
  }

  async pipelineInjectRun(input: PipelineInjectRunInput): Promise<PipelineTestRunResult> {
    return this.wsTransport().invoke('pipeline_inject_run', { input })
  }

  async pipelineManualRun(input: PipelineManualRunInput): Promise<PipelineManualRunResult> {
    return this.wsTransport().invoke('pipeline_manual_run', { input })
  }

  async pipelineExportYaml(
    config: PipelineConfig,
    kind: 'graph' | 'config',
    graphId?: string | null
  ): Promise<string> {
    return this.wsTransport().invoke('pipeline_export_yaml', {
      config,
      kind,
      graphId: graphId ?? null
    })
  }

  async pipelineImportYaml(
    yaml: string,
    current: PipelineConfig,
    mode: 'merge' | 'replace' = 'merge'
  ): Promise<PipelineImportOutcome> {
    return this.wsTransport().invoke('pipeline_import_yaml', { yaml, current, mode })
  }

  async pipelineCompileScript(script: PipelineScript): Promise<null> {
    return this.wsTransport().invoke('pipeline_compile_script', { script })
  }

  async pipelineGoAvailable(): Promise<boolean> {
    return this.wsTransport().invoke('pipeline_go_available')
  }

  async pipelineSetTrace(enabled: boolean): Promise<boolean> {
    return this.wsTransport().invoke('pipeline_set_trace', { enabled })
  }
}
