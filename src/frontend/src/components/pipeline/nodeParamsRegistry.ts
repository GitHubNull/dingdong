/**
 * 节点参数组件注册表：kind → 参数面板组件。
 * NodeInspector 据此动态渲染，新增节点在此登记一行。
 */

import type { Component } from 'vue'

import type { PipelineNodeKind } from '@/services/api/pipelineTypes'
import NodeParamsBatch from './NodeParamsBatch.vue'
import NodeParamsChange from './NodeParamsChange.vue'
import NodeParamsCodec from './NodeParamsCodec.vue'
import NodeParamsComment from './NodeParamsComment.vue'
import NodeParamsCrypto from './NodeParamsCrypto.vue'
import NodeParamsCsv from './NodeParamsCsv.vue'
import NodeParamsDebug from './NodeParamsDebug.vue'
import NodeParamsDelay from './NodeParamsDelay.vue'
import NodeParamsExec from './NodeParamsExec.vue'
import NodeParamsExtract from './NodeParamsExtract.vue'
import NodeParamsFileRead from './NodeParamsFileRead.vue'
import NodeParamsFileWrite from './NodeParamsFileWrite.vue'
import NodeParamsFilter from './NodeParamsFilter.vue'
import NodeParamsFunction from './NodeParamsFunction.vue'
import NodeParamsGo from './NodeParamsGo.vue'
import NodeParamsHash from './NodeParamsHash.vue'
import NodeParamsHookBoundary from './NodeParamsHookBoundary.vue'
import NodeParamsHtml from './NodeParamsHtml.vue'
import NodeParamsHttpIn from './NodeParamsHttpIn.vue'
import NodeParamsHttpRequest from './NodeParamsHttpRequest.vue'
import NodeParamsHttpResponse from './NodeParamsHttpResponse.vue'
import NodeParamsInject from './NodeParamsInject.vue'
import NodeParamsJoin from './NodeParamsJoin.vue'
import NodeParamsJson from './NodeParamsJson.vue'
import NodeParamsRange from './NodeParamsRange.vue'
import NodeParamsSort from './NodeParamsSort.vue'
import NodeParamsSplit from './NodeParamsSplit.vue'
import NodeParamsSwitch from './NodeParamsSwitch.vue'
import NodeParamsTextTemplate from './NodeParamsTextTemplate.vue'
import NodeParamsTimeRange from './NodeParamsTimeRange.vue'
import NodeParamsTrigger from './NodeParamsTrigger.vue'
import NodeParamsXml from './NodeParamsXml.vue'
import NodeParamsYaml from './NodeParamsYaml.vue'

export const NODE_PARAMS_COMPONENTS: Record<PipelineNodeKind, Component> = {
  inject: NodeParamsInject,
  extract: NodeParamsExtract,
  template: NodeParamsExtract,
  decode: NodeParamsCodec,
  encode: NodeParamsCodec,
  decrypt: NodeParamsCrypto,
  encrypt: NodeParamsCrypto,
  hash: NodeParamsHash,
  goScript: NodeParamsGo,
  debug: NodeParamsDebug,
  comment: NodeParamsComment,
  hookIn: NodeParamsHookBoundary,
  hookOut: NodeParamsHookBoundary,
  function: NodeParamsFunction,
  switch: NodeParamsSwitch,
  change: NodeParamsChange,
  range: NodeParamsRange,
  textTemplate: NodeParamsTextTemplate,
  delay: NodeParamsDelay,
  trigger: NodeParamsTrigger,
  exec: NodeParamsExec,
  filter: NodeParamsFilter,
  timeRange: NodeParamsTimeRange,
  httpIn: NodeParamsHttpIn,
  httpResponse: NodeParamsHttpResponse,
  httpRequest: NodeParamsHttpRequest,
  split: NodeParamsSplit,
  join: NodeParamsJoin,
  sort: NodeParamsSort,
  batch: NodeParamsBatch,
  csv: NodeParamsCsv,
  html: NodeParamsHtml,
  json: NodeParamsJson,
  xml: NodeParamsXml,
  yaml: NodeParamsYaml,
  fileWrite: NodeParamsFileWrite,
  fileRead: NodeParamsFileRead
}
