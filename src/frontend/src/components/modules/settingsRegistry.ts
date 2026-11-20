import ProxySettings from '@/components/settings/ProxySettings.vue'
import InterceptSettings from '@/components/settings/InterceptSettings.vue'
import CertificateSettings from '@/components/settings/CertificateSettings.vue'
import UISettings from '@/components/settings/UISettings.vue'
import PerformanceSettings from '@/components/settings/PerformanceSettings.vue'
import SecuritySettings from '@/components/settings/SecuritySettings.vue'
import AdvancedSettings from '@/components/settings/AdvancedSettings.vue'
import LoggingSettings from '@/components/settings/LoggingSettings.vue'
import NetworkConnectionsSettings from '@/components/settings/NetworkConnectionsSettings.vue'
import NetworkHttpSettings from '@/components/settings/NetworkHttpSettings.vue'
import NetworkTlsSettings from '@/components/settings/NetworkTlsSettings.vue'
import NetworkDnsSettings from '@/components/settings/NetworkDnsSettings.vue'
import ShortcutSettings from '@/components/settings/shortcuts/ShortcutSettings.vue'
import ProjectBackupSettings from '@/components/settings/ProjectBackupSettings.vue'
import ProxyAutoSettings from '@/components/settings/ProxyAutoSettings.vue'
import {
  RiSettings3Line,
  RiArrowLeftRightLine,
  RiFileTextLine,
  RiShieldCheckLine,
  RiPaletteLine,
  RiSpeedLine,
  RiToolsLine,
  RiLinksLine,
  RiGlobalLine,
  RiKeyboardLine,
  RiLockLine,
  RiServerLine,
  RiHistoryLine,
  RiMagicLine
} from '@remixicon/vue'
import type { Component } from 'vue'
import { ddIconComponent } from '@/components/ui/icon/ddIconComponent'

/** 历史图标键 → remixicon 组件映射 */
const iconComponents: Record<string, Component> = {
  'fas fa-exchange-alt': RiArrowLeftRightLine,
  'dd-intercept-rules': ddIconComponent('dd-intercept-rules'),
  'fas fa-certificate': RiShieldCheckLine,
  'fas fa-palette': RiPaletteLine,
  'fas fa-tachometer-alt': RiSpeedLine,
  'fas fa-shield-alt': RiShieldCheckLine,
  'fas fa-cogs': RiToolsLine,
  'fas fa-cog': RiSettings3Line,
  'fas fa-file-alt': RiFileTextLine,
  'fas fa-network-wired': RiLinksLine,
  'fas fa-globe': RiGlobalLine,
  'fas fa-keyboard': RiKeyboardLine,
  'fas fa-lock': RiLockLine,
  'fas fa-server': RiServerLine,
  'fas fa-history': RiHistoryLine,
  'dd-proxy-auto': RiMagicLine
}

export const getIconComponent = (iconName: string): Component => {
  return iconComponents[iconName] || RiSettings3Line
}

/** 组件名字符串 → 导入的组件对象（:is 直接给字符串无法解析 script setup 导入的组件） */
const settingsComponents: Record<string, Component> = {
  ProxySettings,
  InterceptSettings,
  CertificateSettings,
  UISettings,
  PerformanceSettings,
  SecuritySettings,
  AdvancedSettings,
  LoggingSettings,
  NetworkConnectionsSettings,
  NetworkHttpSettings,
  NetworkTlsSettings,
  NetworkDnsSettings,
  ShortcutSettings,
  ProjectBackupSettings,
  ProxyAutoSettings
}

export const getSettingsComponent = (componentName: string): Component => {
  return settingsComponents[componentName] || ProxySettings
}
