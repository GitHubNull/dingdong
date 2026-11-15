/**
 * Font Awesome 类名 / 短名称 → @remixicon/vue 组件映射
 *
 * 历史代码中以 'fas fa-xxx' 字符串传递图标，统一在此映射到 Remix Icon 组件。
 * 支持两种输入：'fas fa-search' 与短名 'search'。
 */
import type { Component } from 'vue'
import { ddIconComponent } from '@/components/ui/icon/ddIconComponent'
import { isDdIconName } from '@/components/ui/icon'
import {
  RiAddCircleLine,
  RiAddLine,
  RiAlertLine,
  RiAlignLeft,
  RiArrowDownLine,
  RiArrowLeftLine,
  RiArrowRightLine,
  RiArrowUpLine,
  RiAwardLine,
  RiBookmarkLine,
  RiBugLine,
  RiCalendarLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiCloseLine,
  RiCodeLine,
  RiDashboardLine,
  RiDatabaseLine,
  RiDeleteBinLine,
  RiDownloadLine,
  RiEditLine,
  RiErrorWarningLine,
  RiExchangeLine,
  RiEyeLine,
  RiFileCopyLine,
  RiFileLine,
  RiFileListLine,
  RiFileTextLine,
  RiFileZipLine,
  RiFilterLine,
  RiFolderLine,
  RiFolderOpenLine,
  RiForbidLine,
  RiGitBranchLine,
  RiGlobalLine,
  RiHand,
  RiHeartLine,
  RiHistoryLine,
  RiHomeLine,
  RiImageLine,
  RiInboxLine,
  RiIndeterminateCircleLine,
  RiInformationLine,
  RiKeyLine,
  RiLayoutColumnLine,
  RiListCheck,
  RiListOrdered,
  RiLockLine,
  RiLockUnlockLine,
  RiMenuLine,
  RiMoreLine,
  RiMusicLine,
  RiPaletteLine,
  RiPauseLine,
  RiPlayLine,
  RiQuestionLine,
  RiRefreshLine,
  RiSearchLine,
  RiSendPlaneLine,
  RiServerLine,
  RiSettingsLine,
  RiShareLine,
  RiShieldLine,
  RiSortAsc,
  RiSortDesc,
  RiStarLine,
  RiStopLine,
  RiSubtractLine,
  RiTerminalLine,
  RiTimeLine,
  RiToolsLine,
  RiUploadCloudLine,
  RiUploadLine,
  RiUserLine,
  RiVideoLine,
  RiWifiLine,
  RiWifiOffLine,
  RiWindowLine
} from '@remixicon/vue'

const fasIconMap: Record<string, Component> = {
  // 反馈类
  'fas fa-info-circle': RiInformationLine,
  'fas fa-info': RiInformationLine,
  'fas fa-exclamation-triangle': RiAlertLine,
  'fas fa-exclamation-circle': RiErrorWarningLine,
  'fas fa-question-circle': RiQuestionLine,
  'fas fa-check-circle': RiCheckboxCircleLine,
  'fas fa-times-circle': RiCloseCircleLine,
  'fas fa-times': RiCloseLine,
  // 操作类
  'fas fa-trash': RiDeleteBinLine,
  'fas fa-trash-alt': RiDeleteBinLine,
  'fas fa-edit': RiEditLine,
  'fas fa-copy': RiFileCopyLine,
  'fas fa-redo': RiRefreshLine,
  'fas fa-sync-alt': RiRefreshLine,
  'fas fa-search': RiSearchLine,
  'fas fa-plus': RiAddLine,
  'fas fa-minus': RiSubtractLine,
  'fas fa-play': RiPlayLine,
  'fas fa-pause': RiPauseLine,
  'fas fa-stop': RiStopLine,
  'fas fa-download': RiDownloadLine,
  'fas fa-upload': RiUploadLine,
  'fas fa-cloud-upload-alt': RiUploadCloudLine,
  'fas fa-share': RiShareLine,
  'fas fa-paper-plane': RiSendPlaneLine,
  'fas fa-star': RiStarLine,
  'fas fa-heart': RiHeartLine,
  'fas fa-bookmark': RiBookmarkLine,
  'fas fa-eye': RiEyeLine,
  // 列表 / 排序
  'fas fa-list': RiListCheck,
  'fas fa-list-ol': RiListOrdered,
  'fas fa-sort': RiSortAsc,
  'fas fa-sort-up': RiSortAsc,
  'fas fa-sort-down': RiSortDesc,
  'fas fa-bars': RiMenuLine,
  'fas fa-ellipsis-h': RiMoreLine,
  // 设置 / 工具
  'fas fa-cog': RiSettingsLine,
  'fas fa-cogs': RiSettingsLine,
  'fas fa-tools': RiToolsLine,
  'fas fa-tachometer-alt': RiDashboardLine,
  'fas fa-palette': RiPaletteLine,
  'fas fa-sliders-h': RiSettingsLine,
  // 安全 / 证书
  'fas fa-shield-alt': RiShieldLine,
  'fas fa-lock': RiLockLine,
  'fas fa-unlock': RiLockUnlockLine,
  'fas fa-certificate': RiAwardLine,
  'fas fa-key': RiKeyLine,
  'fas fa-bug': RiBugLine,
  // 导航 / 箭头
  'fas fa-home': RiHomeLine,
  'fas fa-arrow-up': RiArrowUpLine,
  'fas fa-arrow-down': RiArrowDownLine,
  'fas fa-arrow-left': RiArrowLeftLine,
  'fas fa-arrow-right': RiArrowRightLine,
  'fas fa-chevron-up': RiArrowUpLine,
  'fas fa-chevron-down': RiArrowDownLine,
  'fas fa-chevron-left': RiArrowLeftLine,
  'fas fa-chevron-right': RiArrowRightLine,
  'fas fa-exchange-alt': RiExchangeLine,
  // 文件 / 文件夹
  'fas fa-folder': RiFolderLine,
  'fas fa-folder-open': RiFolderOpenLine,
  'fas fa-file': RiFileLine,
  'fas fa-file-alt': RiFileTextLine,
  'fas fa-file-archive': RiFileZipLine,
  'fas fa-file-image': RiImageLine,
  'fas fa-file-audio': RiMusicLine,
  'fas fa-file-video': RiVideoLine,
  'fas fa-columns': RiLayoutColumnLine,
  'fas fa-align-left': RiAlignLeft,
  'fas fa-code': RiCodeLine,
  'fas fa-code-branch': RiGitBranchLine,
  'fas fa-history': RiHistoryLine,
  'fas fa-inbox': RiInboxLine,
  'fas fa-user': RiUserLine,
  'fas fa-wifi-off': RiWifiOffLine,
  'fas fa-image': RiImageLine,
  'fas fa-hand-paper': RiHand,
  // 网络 / 系统
  'fas fa-wifi': RiWifiLine,
  'fas fa-database': RiDatabaseLine,
  'fas fa-server': RiServerLine,
  'fas fa-network-wired': RiGlobalLine,
  'fas fa-terminal': RiTerminalLine,
  'fas fa-window-restore': RiWindowLine,
  'fas fa-calendar-day': RiCalendarLine,
  'fas fa-clock': RiTimeLine,
  'fas fa-filter': RiFilterLine,
  'fas fa-plus-circle': RiAddCircleLine,
  'fas fa-minus-circle': RiIndeterminateCircleLine,
  'fas fa-list-ul': RiFileListLine,
  'fas fa-ban': RiForbidLine
}

/**
 * 将 'fas fa-xxx'、短名 'xxx' 或 'dd-<kebab>' 解析为图标组件。
 * 未知名称返回 null，由调用方决定兜底策略。
 */
export function resolveFasIcon(name?: string | null): Component | null {
  if (!name) return null
  if (name.startsWith('dd-')) {
    return isDdIconName(name) ? ddIconComponent(name) : null
  }
  const key = name.startsWith('fas ') ? name : `fas fa-${name}`
  return fasIconMap[key] ?? null
}

/** 反馈类型（success/info/warning/error）→ 语义图标组件 */
export const feedbackIconMap: Record<string, Component> = {
  success: RiCheckboxCircleLine,
  info: RiInformationLine,
  warning: RiAlertLine,
  error: RiCloseCircleLine
}
