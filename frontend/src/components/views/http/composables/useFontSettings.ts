import { computed, onMounted, ref } from 'vue'

export interface HttpFontSettings {
  family: string
  size: number
  lineHeight: number
}

export interface UseFontSettingsOptions {
  /** 通过 getter 读取父组件字体设置，保证父级替换对象时仍能响应 */
  getFontSettings?: () => HttpFontSettings | undefined
  /** 是否允许使用父组件传入的字体设置作为默认值（Pretty / Raw 为 true） */
  usePropFallback?: boolean
  /** 应用设置时是否写入 localStorage（Pretty / Hex 为 true） */
  persist?: boolean
  /** 挂载时是否读取 localStorage（Pretty / Hex 为 true） */
  loadPersisted?: boolean
  /** 响应式字号是否使用 Raw 视图的钳制算法 */
  clampResponsiveSize?: boolean
}

const DEFAULT_FONT_FAMILY = 'Monaco, Menlo, "Ubuntu Mono", monospace'
const FONT_SIZE_STORAGE_KEY = 'http-viewer-font-size'
const FONT_FAMILY_STORAGE_KEY = 'http-viewer-font-family'

function getResponsiveFontSize(clamp: boolean): number {
  const width = window.innerWidth
  const dpr = window.devicePixelRatio || 1

  let fontSize = 13

  if (width >= 3840) {
    fontSize = 16
  } else if (width >= 2560) {
    fontSize = 15
  } else if (width >= 1920) {
    fontSize = 14
  } else if (width >= 1440) {
    fontSize = 13
  } else {
    fontSize = 12
  }

  if (clamp) {
    // Raw 视图：根据设备像素比调整并限制在 10-20px
    if (dpr > 2) {
      fontSize += 1
    } else if (dpr < 1) {
      fontSize -= 1
    }
    return Math.max(10, Math.min(20, fontSize))
  }

  // Pretty / Hex 视图：根据设备像素比做小数调整后取整
  if (dpr > 2) {
    fontSize += 1
  } else if (dpr > 1.5) {
    fontSize += 0.5
  }

  return Math.round(fontSize)
}

export function useFontSettings(options: UseFontSettingsOptions = {}) {
  const showFontSettings = ref(false)
  const fontSizeOverride = ref<number | null>(null)
  const fontFamilyOverride = ref<string | null>(null)

  const getDefaultFontSize = (): number => getResponsiveFontSize(Boolean(options.clampResponsiveSize))
  const getPropFontSize = (): number | undefined =>
    options.usePropFallback === false ? undefined : options.getFontSettings?.()?.size
  const getPropFontFamily = (): string | undefined =>
    options.usePropFallback === false ? undefined : options.getFontSettings?.()?.family

  const currentFontSize = computed<number>({
    get: () => fontSizeOverride.value ?? getPropFontSize() ?? getDefaultFontSize(),
    set: (value: number) => { fontSizeOverride.value = value }
  })
  const currentFontFamily = computed<string>({
    get: () => fontFamilyOverride.value ?? getPropFontFamily() ?? DEFAULT_FONT_FAMILY,
    set: (value: string) => { fontFamilyOverride.value = value }
  })
  const currentLineHeight = computed<number>(() => options.getFontSettings?.()?.lineHeight || 1.5)

  const tempFontSize = ref(currentFontSize.value)
  const tempFontFamily = ref(currentFontFamily.value)

  function applyFontSettings(): void {
    currentFontSize.value = tempFontSize.value
    currentFontFamily.value = tempFontFamily.value
    showFontSettings.value = false

    if (options.persist) {
      localStorage.setItem(FONT_SIZE_STORAGE_KEY, String(currentFontSize.value))
      localStorage.setItem(FONT_FAMILY_STORAGE_KEY, currentFontFamily.value)
    }
  }

  function cancelFontSettings(): void {
    tempFontSize.value = currentFontSize.value
    tempFontFamily.value = currentFontFamily.value
    showFontSettings.value = false
  }

  function resetFontSettings(): void {
    tempFontSize.value = getDefaultFontSize()
    tempFontFamily.value = DEFAULT_FONT_FAMILY
  }

  function triggerFontSettings(): void {
    showFontSettings.value = true
  }

  onMounted(() => {
    if (!options.loadPersisted) return

    const savedFontSize = localStorage.getItem(FONT_SIZE_STORAGE_KEY)
    const savedFontFamily = localStorage.getItem(FONT_FAMILY_STORAGE_KEY)

    if (savedFontSize) {
      currentFontSize.value = parseInt(savedFontSize)
      tempFontSize.value = currentFontSize.value
    }

    if (savedFontFamily) {
      currentFontFamily.value = savedFontFamily
      tempFontFamily.value = currentFontFamily.value
    }
  })

  return {
    showFontSettings,
    currentFontSize,
    currentFontFamily,
    currentLineHeight,
    tempFontSize,
    tempFontFamily,
    applyFontSettings,
    cancelFontSettings,
    resetFontSettings,
    triggerFontSettings
  }
}
