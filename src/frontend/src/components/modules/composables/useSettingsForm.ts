import { computed, onMounted, reactive, ref, watch } from 'vue'
import { i18n, setLocale } from '@/i18n'
import { normalizeLocale } from '@/i18n/locale'
import { loadStoredSettings, saveStoredSettings } from '@/services/settingsStorage'
import { resetCodeFont, snapshotCodeFont } from '@/stores/codeFont'
import {
  createDefaultSettings,
  SETTING_GROUPS,
  type SettingGroup,
  type SettingKey,
  type SettingsState
} from '../settingsConfig'

export function useSettingsForm() {
  const currentSetting = ref<SettingKey>('proxy')
  const settings = reactive<SettingsState>(createDefaultSettings())

  const settingsGroups = computed<SettingGroup[]>(() => SETTING_GROUPS)

  const currentSettingItem = computed(() => {
    for (const group of settingsGroups.value) {
      const item = group.items.find(item => item.name === currentSetting.value)
      if (item) return item
    }
    return settingsGroups.value[0].items[0]
  })

  const currentSettingTitle = computed(() => currentSettingItem.value.title)

  const selectSetting = (settingName: string) => {
    currentSetting.value = settingName as SettingKey
    console.log('切换到设置:', settingName)
  }

  const handleSettingChange = (...args: unknown[]) => {
    const [key, value] = args
    console.log('设置变更:', key, value)
  }

  const resetCurrentSettings = () => {
    if (!confirm(i18n.global.t('settings.resetConfirm'))) return
    loadDefaultSettings(currentSetting.value)
    if (currentSetting.value === 'ui') resetCodeFont()
  }

  const saveSettings = async () => {
    try {
      const ui = { ...settings.ui, codeFont: snapshotCodeFont() }
      saveStoredSettings({ ...settings, ui })
      alert(i18n.global.t('settings.saveSuccess'))
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      alert(i18n.global.t('settings.saveFailed', { message }))
    }
  }

  const loadDefaultSettings = (settingName: SettingKey) => {
    const defaults = createDefaultSettings()
    Object.assign(settings[settingName], defaults[settingName])
  }

  const loadSettings = () => {
    Object.assign(settings, loadStoredSettings())
    settings.ui.language = normalizeLocale(settings.ui.language)
  }

  watch(() => settings.ui.language, (language) => {
    setLocale(language)
  })

  onMounted(() => {
    loadSettings()
  })

  return {
    currentSetting,
    settings,
    settingsGroups,
    currentSettingItem,
    currentSettingTitle,
    selectSetting,
    handleSettingChange,
    resetCurrentSettings,
    saveSettings
  }
}
