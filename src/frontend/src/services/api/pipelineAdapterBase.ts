import { EnvironmentAdapterBase } from './environmentAdapterBase'
import {
  pipelineTauriApi,
  type PipelineInjectRunInput,
  type PipelineTestRunInput
} from './pipelineTauriApi'
import type {
  PipelineConfig,
  PipelineImportOutcome,
  PipelineManualRunInput,
  PipelineManualRunResult,
  PipelineScript,
  PipelineTestRunResult
} from './pipelineTypes'

export class PipelineAdapterBase extends EnvironmentAdapterBase {
  pipelineValidate(config: PipelineConfig): Promise<null> {
    return pipelineTauriApi.validate(config)
  }

  pipelineTestRun(input: PipelineTestRunInput): Promise<PipelineTestRunResult> {
    return pipelineTauriApi.testRun(input)
  }

  pipelineInjectRun(input: PipelineInjectRunInput): Promise<PipelineTestRunResult> {
    return pipelineTauriApi.injectRun(input)
  }

  pipelineManualRun(input: PipelineManualRunInput): Promise<PipelineManualRunResult> {
    return pipelineTauriApi.manualRun(input)
  }

  pipelineExportYaml(
    config: PipelineConfig,
    kind: 'graph' | 'config',
    graphId?: string | null
  ): Promise<string> {
    return pipelineTauriApi.exportYaml(config, kind, graphId)
  }

  pipelineImportYaml(
    yaml: string,
    current: PipelineConfig,
    mode: 'merge' | 'replace' = 'merge'
  ): Promise<PipelineImportOutcome> {
    return pipelineTauriApi.importYaml(yaml, current, mode)
  }

  pipelineCompileScript(script: PipelineScript): Promise<null> {
    return pipelineTauriApi.compileScript(script)
  }

  pipelineGoAvailable(): Promise<boolean> {
    return pipelineTauriApi.goAvailable()
  }

  pipelineSetTrace(enabled: boolean): Promise<boolean> {
    return pipelineTauriApi.setTrace(enabled)
  }
}
