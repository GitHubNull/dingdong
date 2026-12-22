export const HEX_BYTES_PER_LINE = 16
export const HEX_GROUP_AFTER = 8
export const HEX_TEXT_WIDTH = 49
export const HEX_ASCII_START = HEX_TEXT_WIDTH + 3
export const HEX_LINE_TEXT_WIDTH = HEX_ASCII_START + HEX_BYTES_PER_LINE

export const HEX_COLUMN_STARTS = Array.from(
  { length: HEX_BYTES_PER_LINE },
  (_, column) => column * 3 + (column >= HEX_GROUP_AFTER ? 1 : 0)
)

export interface HexLine {
  offset: number
  address: string
  hex: string
  ascii: string
  byteCount: number
  textStart: number
}

export interface HexModel {
  bytes: Uint8Array
  lines: HexLine[]
  searchText: string
  addressWidth: number
}

export function formatHexAddress(address: number, width = 4): string {
  return address.toString(16).padStart(width, '0').toUpperCase()
}

export function hexLineText(line: HexLine): string {
  return `${line.hex} | ${line.ascii}`
}

export function buildHexModelFromBytes(bytes: Uint8Array): HexModel {
  const lineCount = Math.ceil(bytes.length / HEX_BYTES_PER_LINE)
  const lastOffset = Math.max(0, (lineCount - 1) * HEX_BYTES_PER_LINE)
  const addressWidth = Math.max(4, lastOffset.toString(16).length)
  const lines: HexLine[] = []

  for (let offset = 0; offset < bytes.length; offset += HEX_BYTES_PER_LINE) {
    let hex = ''
    let ascii = ''
    const byteCount = Math.min(HEX_BYTES_PER_LINE, bytes.length - offset)

    for (let column = 0; column < HEX_BYTES_PER_LINE; column++) {
      if (column === HEX_GROUP_AFTER) hex += ' '
      if (column < byteCount) {
        const byte = bytes[offset + column]
        hex += `${byte.toString(16).padStart(2, '0').toUpperCase()} `
        ascii += byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '.'
      } else {
        hex += '   '
        ascii += ' '
      }
    }

    lines.push({
      offset,
      address: formatHexAddress(offset, addressWidth),
      hex,
      ascii,
      byteCount,
      textStart: lines.length * (HEX_LINE_TEXT_WIDTH + 1)
    })
  }

  let cachedSearchText: string | null = null
  return {
    bytes,
    lines,
    addressWidth,
    get searchText() {
      if (cachedSearchText === null) cachedSearchText = lines.map(hexLineText).join('\n')
      return cachedSearchText
    }
  }
}

export function buildHexModel(content: string): HexModel {
  return buildHexModelFromBytes(new TextEncoder().encode(content))
}
