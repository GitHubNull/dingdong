// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import { applyDatetimeSettings } from '@/stores/datetimeFormat'
import { useMessageTransfer } from './useMessageTransfer'

const mocks = vi.hoisted(() => ({
  saveBinaryFile: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn()
}))

vi.mock('@/services/api/ipcApiService', () => ({
  ipcApiService: { saveBinaryFile: mocks.saveBinaryFile }
}))

vi.mock('@/composables/useToast', () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError }
}))

vi.mock('@/i18n', () => ({
  i18n: {
    global: {
      t: (key: string, params?: Record<string, string>) =>
        params ? `${key}|${JSON.stringify(params)}` : key
    }
  }
}))

interface SaveBinaryOptions {
  defaultPath: string
  filters: { name: string; extensions: string[] }[]
}

const writeText = vi.fn()

describe('useMessageTransfer', () => {
  beforeEach(() => {
    applyDatetimeSettings({ mode: 'manual', pattern: 'YYYY-MM-DD HH:mm:ss' })
    vi.stubGlobal('navigator', { clipboard: { writeText } })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('copies text through the clipboard', async () => {
    writeText.mockResolvedValue(undefined)

    await useMessageTransfer().copyText('请求内容')

    expect(writeText).toHaveBeenCalledWith('请求内容')
  })

  it('propagates clipboard failures to the caller', async () => {
    const error = new Error('denied')
    writeText.mockRejectedValue(error)

    await expect(useMessageTransfer().copyText('secret')).rejects.toBe(error)
  })

  it('saves UTF-8 encoded text through the IPC save dialog', async () => {
    mocks.saveBinaryFile.mockResolvedValue('/tmp/message.txt')

    const path = await useMessageTransfer().downloadText({
      content: '请求内容',
      filename: 'message.txt'
    })

    expect(path).toBe('/tmp/message.txt')
    const [data, options] = mocks.saveBinaryFile.mock.calls[0] as [Uint8Array, SaveBinaryOptions]
    expect(new TextDecoder().decode(data)).toBe('请求内容')
    expect(options.defaultPath).toMatch(/^message-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.txt$/)
    expect(options.filters).toEqual([{ name: 'common.saveFile.txtFilter', extensions: ['txt'] }])
    expect(mocks.toastSuccess).toHaveBeenCalledWith('common.saveFile.saved|{"path":"/tmp/message.txt"}')
    expect(mocks.toastError).not.toHaveBeenCalled()
  })

  it('passes custom filters through', async () => {
    mocks.saveBinaryFile.mockResolvedValue('/tmp/output.html')

    const filters = [{ name: 'HTML', extensions: ['html'] }]
    await useMessageTransfer().downloadText({ content: '<html></html>', filename: 'output.html', filters })

    const [, options] = mocks.saveBinaryFile.mock.calls[0] as [Uint8Array, SaveBinaryOptions]
    expect(options.filters).toEqual(filters)
  })

  it('stays silent when the user cancels the save dialog', async () => {
    mocks.saveBinaryFile.mockResolvedValue('')

    const path = await useMessageTransfer().downloadText({ content: 'hello', filename: 'message.txt' })

    expect(path).toBe('')
    expect(mocks.toastSuccess).not.toHaveBeenCalled()
    expect(mocks.toastError).not.toHaveBeenCalled()
  })

  it('reports save failures without throwing', async () => {
    mocks.saveBinaryFile.mockRejectedValue(new Error('disk full'))

    const path = await useMessageTransfer().downloadText({ content: 'hello', filename: 'message.txt' })

    expect(path).toBe('')
    expect(mocks.toastError).toHaveBeenCalledWith('common.saveFile.failed|{"msg":"disk full"}')
    expect(mocks.toastSuccess).not.toHaveBeenCalled()
  })

  it('saves raw bytes with the binary default filter', async () => {
    mocks.saveBinaryFile.mockResolvedValue('/tmp/frame.bin')

    const data = new Uint8Array([0, 1, 2, 255])
    const path = await useMessageTransfer().downloadBytes({ data, filename: 'frame.bin' })

    expect(path).toBe('/tmp/frame.bin')
    const [savedData, options] = mocks.saveBinaryFile.mock.calls[0] as [Uint8Array, SaveBinaryOptions]
    expect(savedData).toBe(data)
    expect(options.defaultPath).toMatch(/^frame-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.bin$/)
    expect(options.filters).toEqual([{ name: 'common.saveFile.binFilter', extensions: ['bin'] }])
    expect(mocks.toastSuccess).toHaveBeenCalledWith('common.saveFile.saved|{"path":"/tmp/frame.bin"}')
  })
})
