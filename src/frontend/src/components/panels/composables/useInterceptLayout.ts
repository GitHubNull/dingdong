import { ref } from 'vue'
import { useLogger } from '@/utils/logger'
import { i18n } from '@/i18n'

const LAYOUT_STORAGE_KEY = 'intercept-panel-layout'

/** 拦截面板的分割方向与比例，含 localStorage 持久化。 */
export function useInterceptLayout() {
  const logger = useLogger()

  const layoutDirection = ref<'horizontal' | 'vertical'>('horizontal')
  const splitRatio = ref(50)

  const saveLayoutPreferences = () => {
    try {
      const preferences = {
        direction: layoutDirection.value,
        splitRatio: splitRatio.value
      }
      localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(preferences))
      logger.debug(i18n.global.t('proxy.intercept.log.layoutSaved'), preferences)
    } catch (error) {
      logger.error(i18n.global.t('proxy.intercept.log.layoutSaveFailed'), { error: error instanceof Error ? error.message : error })
    }
  }

  const loadLayoutPreferences = () => {
    try {
      const stored = localStorage.getItem(LAYOUT_STORAGE_KEY)
      if (stored) {
        const preferences = JSON.parse(stored)
        if (preferences.direction) {
          layoutDirection.value = preferences.direction
        }
        if (preferences.splitRatio) {
          splitRatio.value = preferences.splitRatio
        }
        logger.debug(i18n.global.t('proxy.intercept.log.layoutRestored'), preferences)
      }
    } catch (error) {
      logger.warn(i18n.global.t('proxy.intercept.log.layoutRestoreFailed'), { error: error instanceof Error ? error.message : error })
    }
  }

  const setLayoutDirection = (direction: 'horizontal' | 'vertical') => {
    if (layoutDirection.value !== direction) {
      layoutDirection.value = direction
      saveLayoutPreferences()
      logger.info(i18n.global.t('proxy.intercept.log.layoutDirection'), { direction })
    }
  }

  const handleSplitResize = (split: number) => {
    splitRatio.value = split
    saveLayoutPreferences()
  }

  return {
    layoutDirection,
    splitRatio,
    setLayoutDirection,
    handleSplitResize,
    loadLayoutPreferences
  }
}
