// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { copyTextToClipboard } from './clipboard'

const writeText = vi.fn()
const execCommand = vi.fn()

describe('copyTextToClipboard', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('uses the async clipboard API when available', async () => {
    writeText.mockResolvedValue(undefined)

    await expect(copyTextToClipboard('请求行')).resolves.toBe(true)

    expect(writeText).toHaveBeenCalledWith('请求行')
    expect(execCommand).not.toHaveBeenCalled()
  })

  it('falls back to execCommand when the clipboard API rejects', async () => {
    writeText.mockRejectedValue(new Error('NotAllowedError'))
    execCommand.mockReturnValue(true)

    await expect(copyTextToClipboard('x-header: 1')).resolves.toBe(true)

    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(document.querySelector('textarea')).toBeNull()
  })

  it('falls back to execCommand when the clipboard API is unavailable', async () => {
    vi.stubGlobal('navigator', {})
    execCommand.mockReturnValue(true)

    await expect(copyTextToClipboard('GET / HTTP/1.1')).resolves.toBe(true)

    expect(writeText).not.toHaveBeenCalled()
    expect(execCommand).toHaveBeenCalledWith('copy')
  })

  it('reports failure when both strategies fail', async () => {
    writeText.mockRejectedValue(new Error('denied'))
    execCommand.mockReturnValue(false)

    await expect(copyTextToClipboard('secret')).resolves.toBe(false)
    expect(document.querySelector('textarea')).toBeNull()
  })
})
