export const MAX_ITEM_CHARS = 200_000

export const MAX_COMPARE_UNITS = 200_000

export interface TruncatedText {
  text: string
  truncated: boolean
}

export function truncateText(text: string): TruncatedText {
  if (text.length <= MAX_ITEM_CHARS) return { text, truncated: false }
  return { text: text.slice(0, MAX_ITEM_CHARS), truncated: true }
}
