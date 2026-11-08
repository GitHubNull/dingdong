// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMessageTransfer } from './useMessageTransfer'

const writeText = vi.fn()
const createObjectURL = vi.fn((_blob: Blob) => 'blob:message')
const revokeObjectURL = vi.fn()

describe('useMessageTransfer', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
    document.body.innerHTML = ''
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

  it('downloads with the default MIME without attaching to the body', () => {
    let attachedDuringClick: boolean | undefined
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      attachedDuringClick = document.body.contains(this)
      expect(this.download).toBe('message.txt')
      expect(this.href).toBe('blob:message')
    })

    useMessageTransfer().downloadText({ content: 'hello', filename: 'message.txt' })

    const blob = createObjectURL.mock.calls[0][0] as Blob
    expect(blob.type).toBe('text/plain')
    expect(attachedDuringClick).toBe(false)
    expect(document.body.querySelector('a')).toBeNull()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:message')
  })

  it('honors custom MIME and temporary body attachment', () => {
    let attachedDuringClick: boolean | undefined
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      attachedDuringClick = document.body.contains(this)
    })

    useMessageTransfer().downloadText({
      content: 'hello',
      filename: 'message.txt',
      mime: 'text/plain;charset=utf-8',
      attachToBody: true
    })

    const blob = createObjectURL.mock.calls[0][0] as Blob
    expect(blob.type).toBe('text/plain;charset=utf-8')
    expect(attachedDuringClick).toBe(true)
    expect(document.body.querySelector('a')).toBeNull()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:message')
  })

  it('removes the anchor and revokes the URL when clicking fails', () => {
    const error = new Error('click failed')
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      throw error
    })

    expect(() => useMessageTransfer().downloadText({
      content: 'hello',
      filename: 'message.txt',
      attachToBody: true
    })).toThrow(error)

    expect(document.body.querySelector('a')).toBeNull()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:message')
  })
})
