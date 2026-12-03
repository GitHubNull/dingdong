import { describe, expect, it } from 'vitest'
import { qrExportFileName } from './useQrExport'

describe('qrExportFileName', () => {
  it('builds a sanitized filename from nickname and ip', () => {
    expect(qrExportFileName('月见', '192.168.1.5')).toBe('dingdong-qr-月见-192.168.1.5.png')
    expect(qrExportFileName('Kernel Fox', '10.0.0.2')).toBe('dingdong-qr-Kernel-Fox-10.0.0.2.png')
  })

  it('strips invalid path characters and trims separators', () => {
    expect(qrExportFileName('a/b:c*?"<>|d', null)).toBe('dingdong-qr-a-b-c-d-lan.png')
    expect(qrExportFileName('***', '1.2.3.4')).toBe('dingdong-qr-dingdong-1.2.3.4.png')
  })

  it('caps nickname length', () => {
    const name = qrExportFileName('x'.repeat(80), '1.2.3.4')
    expect(name.length).toBeLessThanOrEqual('dingdong-qr--1.2.3.4.png'.length + 40)
  })
})
