import { describe, expect, it } from 'vitest'

import {
  MANUAL_PIPELINE_BLOCKED_PREFIX,
  hasManualBinding,
  isManualPipelineBlockedError,
  parseManualPipelineBlockedError,
  sanitizeManualPipelineBinding
} from './manualPipeline'

describe('manualPipeline helpers', () => {
  it('解析本地阻止前缀：兼容 Error 与 string，剥离前缀', () => {
    expect(parseManualPipelineBlockedError(new Error(`${MANUAL_PIPELINE_BLOCKED_PREFIX}绑定图已停用`))).toBe(
      '绑定图已停用'
    )
    expect(parseManualPipelineBlockedError(`${MANUAL_PIPELINE_BLOCKED_PREFIX} 流式不支持 `)).toBe(
      '流式不支持'
    )
    expect(
      parseManualPipelineBlockedError(
        new Error(`操作 replay.request 失败：${MANUAL_PIPELINE_BLOCKED_PREFIX}绑定加密图「X」已停用`)
      )
    ).toBe('绑定加密图「X」已停用')
    expect(
      parseManualPipelineBlockedError(`wrap ${MANUAL_PIPELINE_BLOCKED_PREFIX} 原因 `)
    ).toBe('原因')
    expect(parseManualPipelineBlockedError('普通网络失败')).toBeNull()
    expect(parseManualPipelineBlockedError(new Error('普通网络失败'))).toBeNull()
    expect(parseManualPipelineBlockedError(undefined)).toBeNull()
    expect(isManualPipelineBlockedError(new Error(`${MANUAL_PIPELINE_BLOCKED_PREFIX}x`))).toBe(true)
    expect(isManualPipelineBlockedError('timeout')).toBe(false)
  })

  it('白名单清洗绑定：未携带/合法/非法分支', () => {
    expect(sanitizeManualPipelineBinding(undefined)).toEqual({ binding: null, error: null })
    expect(sanitizeManualPipelineBinding(null)).toEqual({ binding: null, error: null })

    const valid = sanitizeManualPipelineBinding({
      encryptGraphId: '  g-enc  ',
      encryptGraphName: ' 加密 ',
      decryptGraphId: 'g-dec',
      decryptGraphName: '解密',
      sourceRequestId: 12,
      unknown: 'drop-me'
    })
    expect(valid.error).toBeNull()
    expect(valid.binding).toEqual({
      encryptGraphId: 'g-enc',
      encryptGraphName: '加密',
      decryptGraphId: 'g-dec',
      decryptGraphName: '解密',
      sourceRequestId: 12
    })
    expect('unknown' in (valid.binding as object)).toBe(false)

    expect(sanitizeManualPipelineBinding({ encryptGraphId: 'x', sourceRequestId: ' 7 ' }).binding)
      .toMatchObject({ sourceRequestId: '7' })
    expect(sanitizeManualPipelineBinding({ encryptGraphId: 'x', encryptGraphName: 5 }).binding)
      .toEqual({ encryptGraphId: 'x' })

    for (const raw of [
      'text',
      [],
      {},
      { encryptGraphId: 3 },
      { encryptGraphId: '   ' },
      { encryptGraphId: 'x'.repeat(300) }
    ]) {
      const result = sanitizeManualPipelineBinding(raw)
      expect(result.binding).toBeNull()
      expect(result.error).toBeTruthy()
    }
  })

  it('识别带绑定记录（含嵌套本地历史 request/originalRequest）', () => {
    expect(hasManualBinding(null)).toBe(false)
    expect(hasManualBinding({})).toBe(false)
    expect(hasManualBinding({ manualPipeline: { encryptGraphId: 'g' } })).toBe(true)
    expect(hasManualBinding({ manual_pipeline: { encryptGraphId: 'g' } })).toBe(true)
    expect(hasManualBinding({ request: { manualPipeline: { encryptGraphId: 'g' } } })).toBe(true)
    expect(
      hasManualBinding({ originalRequest: { manual_pipeline: { encryptGraphId: 'g' } } })
    ).toBe(true)
    expect(hasManualBinding({ request: { method: 'GET' }, originalRequest: {} })).toBe(false)
    expect(hasManualBinding({ manualPipeline: null })).toBe(false)
  })
})
