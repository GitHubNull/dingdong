import { beforeEach, describe, expect, it } from 'vitest'
import { applyDatetimeSettings } from '@/stores/datetimeFormat'
import { qrExportFileName } from './useQrExport'

beforeEach(() => {
  applyDatetimeSettings({ mode: 'manual', pattern: 'YYYY-MM-DD HH:mm:ss' })
})

describe('qrExportFileName', () => {
  it('builds a sanitized filename from nickname and ip', () => {
    expect(qrExportFileName('月见', '192.168.1.5')).toMatch(
      /^dingdong-qr-月见-192\.168\.1\.5-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.png$/
    )
    expect(qrExportFileName('Kernel Fox', '10.0.0.2')).toMatch(
      /^dingdong-qr-Kernel-Fox-10\.0\.0\.2-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.png$/
    )
  })

  it('strips invalid path characters and trims separators', () => {
    expect(qrExportFileName('a/b:c*?"<>|d', null)).toMatch(/^dingdong-qr-a-b-c-d-lan-.+\.png$/)
    expect(qrExportFileName('***', '1.2.3.4')).toMatch(/^dingdong-qr-dingdong-1\.2\.3\.4-.+\.png$/)
  })

  it('caps nickname length', () => {
    const name = qrExportFileName('x'.repeat(80), '1.2.3.4')
    expect(name.length).toBeLessThanOrEqual('dingdong-qr--1.2.3.4-.png'.length + 40 + 20)
  })
})
