/**
 * 将文本转换为十六进制 dump，格式与 HttpHexView 保持一致：
 * 每行 16 字节，左侧 hex、右侧 ASCII，中间以 ` | ` 分隔。
 */
export function toHexDump(content: string): string {
  const bytes = new TextEncoder().encode(content)
  let result = ''

  for (let i = 0; i < bytes.length; i += 16) {
    let hex = ''
    let ascii = ''

    // 处理一行的 16 个字节
    for (let j = 0; j < 16; j++) {
      if (i + j < bytes.length) {
        const byte = bytes[i + j]
        hex += byte.toString(16).padStart(2, '0').toUpperCase() + ' '
        ascii += (byte >= 32 && byte <= 126) ? String.fromCharCode(byte) : '.'
      } else {
        hex += '   ' // 3 个空格补齐
        ascii += ' '
      }
    }

    result += `${hex.padEnd(48, ' ')} | ${ascii}\n`
  }

  return result.trim()
}

export function formatHexAddress(address: number): string {
  return address.toString(16).padStart(8, '0').toUpperCase()
}
