import libZhCommon from 'dingdong-ui/i18n/zh-CN/common.json'
import libZhUi from 'dingdong-ui/i18n/zh-CN/ui.json'
import libEnCommon from 'dingdong-ui/i18n/en-US/common.json'
import libEnUi from 'dingdong-ui/i18n/en-US/ui.json'
import zhCommon from './zh-CN/common.json'
import zhLayout from './zh-CN/layout.json'
import zhRequest from './zh-CN/request.json'
import zhRequestExtras from './zh-CN/requestExtras.json'
import zhProxy from './zh-CN/proxy.json'
import zhTraffic from './zh-CN/traffic.json'
import zhTarget from './zh-CN/target.json'
import zhRepeater from './zh-CN/repeater.json'
import zhIntruder from './zh-CN/intruder.json'
import zhIntruderSettings from './zh-CN/intruderSettings.json'
import zhIntruderPool from './zh-CN/intruderPool.json'
import zhIntruderResults from './zh-CN/intruderResults.json'
import zhDecoder from './zh-CN/decoder.json'
import zhComparer from './zh-CN/comparer.json'
import zhLog from './zh-CN/log.json'
import zhPlugins from './zh-CN/plugins.json'
import zhSettings from './zh-CN/settings.json'
import zhSettingsPages from './zh-CN/settingsPages.json'
import zhSettingsNetwork from './zh-CN/settingsNetwork.json'
import zhSettingsNetworkTls from './zh-CN/settingsNetworkTls.json'
import zhSettingsShortcuts from './zh-CN/settingsShortcuts.json'
import zhUi from './zh-CN/ui.json'
import zhFilter from './zh-CN/filter.json'
import zhFilterExtras from './zh-CN/filterExtras.json'
import zhMobile from './zh-CN/mobile.json'
import zhProjectProgress from './zh-CN/projectProgress.json'
import zhMock from './zh-CN/mock.json'
import zhHammer from './zh-CN/hammer.json'
import zhProxyAuto from './zh-CN/proxyAuto.json'
import zhSession from './zh-CN/session.json'
import zhSessionTabs from './zh-CN/sessionTabs.json'
import zhAuthz from './zh-CN/authz.json'
import zhAuthzConfig from './zh-CN/authzConfig.json'
import zhHelp from './zh-CN/help.json'
import zhEnvironment from './zh-CN/environment.json'
import zhPipeline from './zh-CN/pipeline.json'
import zhPipelineExtra from './zh-CN/pipelineExtra.json'
import zhPipelineHookMap from './zh-CN/pipelineHookMap.json'
import zhPipelineNodeParams from './zh-CN/pipelineNodeParams.json'
import zhStartupAnimation from './zh-CN/startupAnimation.json'
import enCommon from './en-US/common.json'
import enLayout from './en-US/layout.json'
import enRequest from './en-US/request.json'
import enRequestExtras from './en-US/requestExtras.json'
import enProxy from './en-US/proxy.json'
import enTraffic from './en-US/traffic.json'
import enTarget from './en-US/target.json'
import enRepeater from './en-US/repeater.json'
import enIntruder from './en-US/intruder.json'
import enIntruderSettings from './en-US/intruderSettings.json'
import enIntruderPool from './en-US/intruderPool.json'
import enIntruderResults from './en-US/intruderResults.json'
import enDecoder from './en-US/decoder.json'
import enComparer from './en-US/comparer.json'
import enLog from './en-US/log.json'
import enPlugins from './en-US/plugins.json'
import enSettings from './en-US/settings.json'
import enSettingsPages from './en-US/settingsPages.json'
import enSettingsNetwork from './en-US/settingsNetwork.json'
import enSettingsNetworkTls from './en-US/settingsNetworkTls.json'
import enSettingsShortcuts from './en-US/settingsShortcuts.json'
import enUi from './en-US/ui.json'
import enFilter from './en-US/filter.json'
import enFilterExtras from './en-US/filterExtras.json'
import enMobile from './en-US/mobile.json'
import enProjectProgress from './en-US/projectProgress.json'
import enMock from './en-US/mock.json'
import enHammer from './en-US/hammer.json'
import enProxyAuto from './en-US/proxyAuto.json'
import enSession from './en-US/session.json'
import enSessionTabs from './en-US/sessionTabs.json'
import enAuthz from './en-US/authz.json'
import enAuthzConfig from './en-US/authzConfig.json'
import enHelp from './en-US/help.json'
import enEnvironment from './en-US/environment.json'
import enPipeline from './en-US/pipeline.json'
import enPipelineExtra from './en-US/pipelineExtra.json'
import enPipelineHookMap from './en-US/pipelineHookMap.json'
import enPipelineNodeParams from './en-US/pipelineNodeParams.json'
import enStartupAnimation from './en-US/startupAnimation.json'

type MessageTree = { [key: string]: string | MessageTree }

function deepMerge(target: MessageTree, source: MessageTree): MessageTree {
  for (const key of Object.keys(source)) {
    const value = source[key]
    const existing = target[key]
    if (
      value !== null && existing !== null &&
      typeof value === 'object' && !Array.isArray(value) &&
      typeof existing === 'object' && !Array.isArray(existing)
    ) {
      deepMerge(existing as MessageTree, value as MessageTree)
    } else {
      target[key] = value
    }
  }
  return target
}

function buildLocale(...parts: MessageTree[]): MessageTree {
  return parts.reduce<MessageTree>((acc, part) => deepMerge(acc, part), {})
}

// dingdong-ui 组件库词条作为基底，主应用同名词条覆盖/扩展（已核对零冲突）
export const messages = {
  'zh-CN': buildLocale(
    libZhCommon, libZhUi,
    zhCommon, zhLayout, zhRequest, zhRequestExtras, zhProxy, zhTraffic,
    zhTarget, zhRepeater, zhIntruder, zhIntruderSettings, zhIntruderPool, zhIntruderResults, zhDecoder, zhComparer, zhLog,
    zhPlugins, zhSettings, zhSettingsPages, zhUi, zhFilter, zhMobile, zhSettingsNetwork, zhSettingsNetworkTls,
    zhSettingsShortcuts, zhProjectProgress, zhMock, zhHammer, zhProxyAuto, zhSession, zhSessionTabs, zhAuthz, zhAuthzConfig, zhHelp, zhEnvironment, zhPipeline, zhPipelineExtra, zhPipelineHookMap, zhPipelineNodeParams, zhFilterExtras, zhStartupAnimation
  ),
  'en-US': buildLocale(
    libEnCommon, libEnUi,
    enCommon, enLayout, enRequest, enRequestExtras, enProxy, enTraffic,
    enTarget, enRepeater, enIntruder, enIntruderSettings, enIntruderPool, enIntruderResults, enDecoder, enComparer, enLog,
    enPlugins, enSettings, enSettingsPages, enUi, enFilter, enMobile, enSettingsNetwork, enSettingsNetworkTls,
    enSettingsShortcuts, enProjectProgress, enMock, enHammer, enProxyAuto, enSession, enSessionTabs, enAuthz, enAuthzConfig, enHelp, enEnvironment, enPipeline, enPipelineExtra, enPipelineHookMap, enPipelineNodeParams, enFilterExtras, enStartupAnimation
  )
}
