import { computed, onMounted, reactive, ref } from 'vue'
import {
  createDefaultSettings,
  SETTING_GROUPS,
  type SettingGroup,
  type SettingKey,
  type SettingsState
} from '../settingsConfig'

const SETTINGS_STORAGE_KEY = 'dingdong_settings'

/**
 * 设置模块的表单状态与持久化逻辑。
 * 组件只负责布局与动态组件渲染。
 */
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
    // 这里可以实时保存设置或标记为已修改
  }

  const resetCurrentSettings = () => {
    if (!confirm('确定要重置当前设置吗？此操作无法撤销。')) return

    console.log('重置设置:', currentSetting.value)
    // 重置到默认值
    loadDefaultSettings(currentSetting.value)
  }

  const saveSettings = async () => {
    try {
      console.log('保存设置:', settings)

      // 保存到localStorage
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))

      // 如果需要，也可以保存到后端
      // await apiService.saveSettings(settings)

      alert('设置保存成功!')
    } catch (error) {
      console.error('保存设置失败:', error)
      alert('保存设置失败: ' + (error instanceof Error ? error.message : String(error)))
    }
  }

  const loadDefaultSettings = (settingName: SettingKey) => {
    const defaults = createDefaultSettings()
    Object.assign(settings[settingName], defaults[settingName])
  }

  const loadSettings = () => {
    try {
      const stored = localStorage.getItem(SETTINGS_STORAGE_KEY)
      if (stored) {
        const storedSettings = JSON.parse(stored)
        Object.assign(settings, storedSettings)
        console.log('设置已从本地存储恢复')
      }
    } catch (error) {
      console.warn('恢复设置失败:', error)
    }
  }

  onMounted(() => {
    console.log('设置模块初始化')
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
