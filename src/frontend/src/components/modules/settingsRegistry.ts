import type { Component } from 'vue'
import {
  RiFontSize,
  RiGlobalLine,
  RiKeyboardLine,
  RiLinksLine,
  RiLockLine,
  RiPaletteLine,
  RiServerLine,
  RiSettings3Line
} from '@remixicon/vue'

import CertificateSettings from '@/components/settings/CertificateSettings.vue'
import DisplaySettings from '@/components/settings/DisplaySettings.vue'
import InterceptSettings from '@/components/settings/InterceptSettings.vue'
import LoggingSettings from '@/components/settings/LoggingSettings.vue'
import MessageEditorSettings from '@/components/settings/MessageEditorSettings.vue'
import MockSettings from '@/components/settings/MockSettings.vue'
import NetworkConnectionsSettings from '@/components/settings/NetworkConnectionsSettings.vue'
import NetworkDnsSettings from '@/components/settings/NetworkDnsSettings.vue'
import NetworkHttpSettings from '@/components/settings/NetworkHttpSettings.vue'
import NetworkTlsSettings from '@/components/settings/NetworkTlsSettings.vue'
import ProjectBackupSettings from '@/components/settings/ProjectBackupSettings.vue'
import ProxyAutoSettings from '@/components/settings/ProxyAutoSettings.vue'
import ProxySettings from '@/components/settings/ProxySettings.vue'
import RepeaterSettings from '@/components/settings/RepeaterSettings.vue'
import SuiteProjectSettings from '@/components/settings/SuiteProjectSettings.vue'
import TargetScopeSettings from '@/components/settings/TargetScopeSettings.vue'
import TrafficSettings from '@/components/settings/TrafficSettings.vue'
import ShortcutSettings from '@/components/settings/shortcuts/ShortcutSettings.vue'
import { ddIconComponent } from '@/components/ui/icon/ddIconComponent'

/** 目录图标键 → 组件；DdIcon 自制图标与 remixicon 通用控件图标混用。 */
const iconComponents: Record<string, Component> = {
  'dd-listener': ddIconComponent('dd-listener'),
  'dd-intercept-rules': ddIconComponent('dd-intercept-rules'),
  'dd-wand': ddIconComponent('dd-wand'),
  'dd-mock': ddIconComponent('dd-mock'),
  'dd-repeater': ddIconComponent('dd-repeater'),
  'dd-scope': ddIconComponent('dd-scope'),
  'dd-traffic-log': ddIconComponent('dd-traffic-log'),
  'dd-log': ddIconComponent('dd-log'),
  'dd-history': ddIconComponent('dd-history'),
  'dd-certificate': ddIconComponent('dd-certificate'),
  'dd-project': ddIconComponent('dd-project'),
  'ri-links': RiLinksLine,
  'ri-global': RiGlobalLine,
  'ri-lock': RiLockLine,
  'ri-server': RiServerLine,
  'ri-palette': RiPaletteLine,
  'ri-font-size': RiFontSize,
  'ri-keyboard': RiKeyboardLine
}

export const getIconComponent = (iconName: string): Component => {
  return iconComponents[iconName] ?? RiSettings3Line
}

/** 组件名字符串 → 导入的组件对象（:is 直接给字符串无法解析 script setup 导入的组件）。 */
const settingsComponents: Record<string, Component> = {
  ProxySettings,
  RepeaterSettings,
  InterceptSettings,
  ProxyAutoSettings,
  MockSettings,
  TargetScopeSettings,
  TrafficSettings,
  LoggingSettings,
  ProjectBackupSettings,
  NetworkConnectionsSettings,
  NetworkHttpSettings,
  NetworkTlsSettings,
  NetworkDnsSettings,
  CertificateSettings,
  DisplaySettings,
  MessageEditorSettings,
  ShortcutSettings,
  SuiteProjectSettings
}

export const getSettingsComponent = (componentName: string): Component | undefined => {
  return settingsComponents[componentName]
}