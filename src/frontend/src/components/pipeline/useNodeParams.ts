/**
 * 节点检视面板参数组合式：选中节点读写代理、选项表与删除操作。
 * 节点直接取自 store（单一事实源），各参数子组件各自调用本组合式。
 */

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import {
  CIPHER_OPTIONS,
  CODEC_OPTIONS,
  HASH_OPTIONS,
  type PipelineNode
} from '@/services/api/pipelineTypes'
import { pipelineStore } from '@/stores/pipeline'
import { isBoundaryKind } from './nodeCatalog'
import { removeNodes } from './pipelineCanvasOps'

export function useNodeParams() {
  const { t } = useI18n()

  const node = computed<PipelineNode | null>(() => {
    const graph = pipelineStore.selectedGraph.value
    if (!graph) return null
    return graph.nodes.find((item) => item.id === pipelineStore.selectedNodeId.value) ?? null
  })

  /** params 是 Record<string, unknown>：包一层字符串读写代理供 v-model 用。 */
  const params = computed<Record<string, unknown>>(() => node.value?.params ?? {})

  function strProxy(key: string, fallback = '') {
    return computed({
      get: () => String(params.value[key] ?? fallback),
      set: (value: string) => {
        params.value[key] = value
      }
    })
  }

  const targetLocation = computed({
    get: () => String((params.value.target as Record<string, unknown> | undefined)?.location ?? 'body'),
    set: (value: string) => {
      const target = (params.value.target ?? {}) as Record<string, unknown>
      target.location = value
      params.value.target = target
    }
  })
  const targetSelector = computed({
    get: () => String((params.value.target as Record<string, unknown> | undefined)?.selector ?? ''),
    set: (value: string) => {
      const target = (params.value.target ?? {}) as Record<string, unknown>
      target.selector = value
      params.value.target = target
    }
  })

  const extractSelector = strProxy('selector')
  const saveAsValue = strProxy('saveAs')
  const regexValue = strProxy('regex')
  const templateValue = strProxy('template')
  const codecValue = strProxy('codec')
  const keyValue = strProxy('key')
  const ivValue = strProxy('iv')
  const algorithmValue = strProxy('algorithm')
  const hashValue = strProxy('hash')
  const scriptIdValue = strProxy('scriptId')
  const timeoutMsValue = strProxy('timeoutMs')
  const extractSource = strProxy('source', 'header')
  const keyEncoding = strProxy('keyEncoding', 'utf8')
  const ivEncoding = strProxy('ivEncoding', 'utf8')
  const inputEncoding = strProxy('inputEncoding')
  const outputEncoding = strProxy('outputEncoding')
  const cipherOrder = strProxy('cipherOrder', 'c1c3c2')
  const hashOutput = strProxy('outputEncoding', 'hex')

  const isSym = computed(() => /^(aes|sm4)/.test(algorithmValue.value))
  const needsIv = computed(() => isSym.value && !algorithmValue.value.endsWith('ecb'))
  const isSm2 = computed(() => algorithmValue.value === 'sm2')
  const isRsa = computed(() => algorithmValue.value.startsWith('rsa'))

  const injectMethod = strProxy('method', 'GET')
  const injectUrl = strProxy('url', 'http://example.test/')
  const injectStatusCode = strProxy('statusCode', '200')
  const injectHeaders = strProxy('headers')
  const injectBody = strProxy('body')
  const injectVars = strProxy('vars')
  const injectDirection = strProxy('direction')

  const debugOutput = strProxy('output', 'all')
  const debugLabel = strProxy('label')
  const listenLive = computed({
    get: () => params.value.listenLive === true,
    set: (value: boolean) => {
      params.value.listenLive = value
    }
  })

  const commentText = strProxy('text')
  const commentNote = computed({
    get: () => node.value?.comment ?? '',
    set: (value: string) => {
      if (node.value) node.value.comment = value
    }
  })

  const targetLocationOptions = computed(() =>
    ['body', 'jsonPointer', 'formField', 'header', 'urlQuery'].map((value) => ({
      value,
      label: t(`pipeline.params.locations.${value}`)
    }))
  )
  const sourceOptions = computed(() =>
    ['body', 'header', 'json', 'form', 'query'].map((value) => ({
      value,
      label: t(`pipeline.params.sources.${value}`)
    }))
  )
  const injectDirectionOptions = computed(() =>
    ['', 'request', 'response'].map((value) => ({
      value,
      label: value ? t(`pipeline.direction.${value}`) : t('pipeline.params.directions.auto')
    }))
  )
  const debugOutputOptions = computed(() =>
    ['body', 'headers', 'vars', 'all'].map((value) => ({
      value,
      label: t(`pipeline.params.outputs.${value}`)
    }))
  )

  const codecOptions = CODEC_OPTIONS.map((value) => ({ value, label: value }))
  const cipherOptions = CIPHER_OPTIONS.map((value) => ({ value, label: value }))
  const hashOptions = HASH_OPTIONS.map((value) => ({ value, label: value }))
  const keyEncodingOptions = [
    { value: 'utf8', label: 'UTF-8' },
    { value: 'hex', label: 'Hex' },
    { value: 'base64', label: 'Base64' }
  ]
  const dataEncodingOptions = [
    { value: '', label: 'auto' },
    { value: 'raw', label: 'raw' },
    { value: 'hex', label: 'hex' },
    { value: 'base64', label: 'base64' }
  ]
  const cipherOrderOptions = [
    { value: 'c1c3c2', label: 'C1C3C2' },
    { value: 'c1c2c3', label: 'C1C2C3' }
  ]
  const hashOutputOptions = [
    { value: 'hex', label: 'hex' },
    { value: 'base64', label: 'base64' }
  ]

  const goMissing = computed(() => pipelineStore.goAvailable.value === false)
  const scriptOptions = computed(() => [
    { value: '', label: t('pipeline.script.placeholder') },
    ...pipelineStore.config.value.scripts.map((script) => ({
      value: script.id,
      label: script.name || script.id
    }))
  ])

  function removeNode(): void {
    const graph = pipelineStore.selectedGraph.value
    if (!graph || !node.value || isBoundaryKind(node.value.kind)) return
    removeNodes(graph, [node.value.id])
    pipelineStore.selectNode('')
  }

  return {
    node,
    params,
    strProxy,
    targetLocation,
    targetSelector,
    targetLocationOptions,
    extractSelector,
    saveAsValue,
    regexValue,
    templateValue,
    codecValue,
    keyValue,
    ivValue,
    algorithmValue,
    hashValue,
    scriptIdValue,
    timeoutMsValue,
    extractSource,
    keyEncoding,
    ivEncoding,
    inputEncoding,
    outputEncoding,
    cipherOrder,
    hashOutput,
    needsIv,
    isSm2,
    isRsa,
    injectMethod,
    injectUrl,
    injectStatusCode,
    injectHeaders,
    injectBody,
    injectVars,
    injectDirection,
    debugOutput,
    debugLabel,
    listenLive,
    commentText,
    commentNote,
    sourceOptions,
    injectDirectionOptions,
    debugOutputOptions,
    codecOptions,
    cipherOptions,
    hashOptions,
    keyEncodingOptions,
    dataEncodingOptions,
    cipherOrderOptions,
    hashOutputOptions,
    goMissing,
    scriptOptions,
    removeNode
  }
}
