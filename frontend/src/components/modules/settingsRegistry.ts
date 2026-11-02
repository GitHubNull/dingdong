import ProxySettings from '@/components/settings/ProxySettings.vue'
import CertificateSettings from '@/components/settings/CertificateSettings.vue'
import UISettings from '@/components/settings/UISettings.vue'
import PerformanceSettings from '@/components/settings/PerformanceSettings.vue'
import SecuritySettings from '@/components/settings/SecuritySettings.vue'
import AdvancedSettings from '@/components/settings/AdvancedSettings.vue'
import LoggingSettings from '@/components/settings/LoggingSettings.vue'
import {
  RiSettings3Line,
  RiArrowLeftRightLine,
  RiFileTextLine,
  RiShieldCheckLine,
  RiPaletteLine,
  RiSpeedLine,
  RiToolsLine
} from '@remixicon/vue'
import type { Component } from 'vue'

/** 历史图标键 → remixicon 组件映射 */
const iconComponents: Record<string, Component> = {
  'fas fa-exchange-alt': RiArrowLeftRightLine,
  'fas fa-certificate': RiShieldCheckLine,
  'fas fa-palette': RiPaletteLine,
  'fas fa-tachometer-alt': RiSpeedLine,
  'fas fa-shield-alt': RiShieldCheckLine,
  'fas fa-cogs': RiToolsLine,
  'fas fa-cog': RiSettings3Line,
  'fas fa-file-alt': RiFileTextLine
}

export const getIconComponent = (iconName: string): Component => {
  return iconComponents[iconName] || RiSettings3Line
}

/** 组件名字符串 → 导入的组件对象（:is 直接给字符串无法解析 script setup 导入的组件） */
const settingsComponents: Record<string, Component> = {
  ProxySettings,
  CertificateSettings,
  UISettings,
  PerformanceSettings,
  SecuritySettings,
  AdvancedSettings,
  LoggingSettings
}

export const getSettingsComponent = (componentName: string): Component => {
  return settingsComponents[componentName] || ProxySettings
}
