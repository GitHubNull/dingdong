<!--
  报文工具：按组拆分的多个入口按钮（发送到 / 视图 / 导出），各组点击弹出本组面板
  行项与触发按钮使用 dingdong-ui 组件；开闭状态自持，动作项点击后关闭，开关项保持打开
-->
<template>
  <div ref="rootRef" class="msg-tools">
    <div v-for="group in groups" :key="group.key" class="msg-tools-entry">
      <GButton
        variant="icon"
        size="sm"
        icon-only
        :class="{ 'msg-tools-btn-open': openKey === group.key }"
        :title="group.title"
        :aria-label="group.title"
        @click="toggle(group.key)"
      >
        <component :is="group.icon" size="14" />
      </GButton>
      <div v-if="openKey === group.key" class="msg-tools-panel" role="menu">
        <div class="msg-tools-group-title">{{ group.title }}</div>
        <GDropdownItem
          v-for="item in group.items"
          v-show="item.visible !== false"
          :key="item.key"
          :disabled="item.disabled"
          @click="onItem(item)"
        >
          <span class="msg-tools-item-content">
            <component :is="item.icon" v-if="item.icon" size="14" class="msg-tools-item-icon" />
            <DdIcon v-else-if="item.ddIcon" :name="item.ddIcon" size="14" class="msg-tools-item-icon" />
            <span class="msg-tools-item-label">{{ item.label }}</span>
            <RiCheckLine v-if="item.checked" size="14" class="msg-tools-check" />
          </span>
        </GDropdownItem>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiBracesLine,
  RiCheckLine,
  RiDownloadLine,
  RiEyeLine,
  RiFileCopyLine,
  RiListOrdered,
  RiParagraph,
  RiQuillPenLine,
  RiScalesLine,
  RiScreenshotLine,
  RiSendPlaneLine,
  RiShareForwardLine,
  RiTextWrap
} from '@remixicon/vue'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GDropdownItem from 'dingdong-ui/components/feedback/GDropdownItem.vue'
import { DdIcon } from '@/components/ui/icon'
import type { DdIconName } from '@/components/ui/icon/ddIconRegistry'

const { t } = useI18n()

interface ToolItem {
  key: string
  label: string
  icon?: Component
  ddIcon?: DdIconName
  disabled?: boolean
  visible?: boolean
  checked?: boolean
}

interface ToolGroup {
  key: string
  title: string
  icon: Component
  items: ToolItem[]
}

interface Props {
  type: 'request' | 'response'
  hasMessage: boolean
  showSendToRepeater?: boolean
  showSendToIntruder?: boolean
  showSessionApply?: boolean
  textTogglesDisabled: boolean
  lineNumbersDisabled: boolean
  shotDisabled: boolean
  showEol: boolean
  softWrap: boolean
  showLineNumbers: boolean
}

const props = withDefaults(defineProps<Props>(), {
  showSendToRepeater: false,
  showSendToIntruder: false,
  showSessionApply: false
})

const emit = defineEmits<{
  action: [key: string]
  'update:showEol': [value: boolean]
  'update:softWrap': [value: boolean]
  'update:showLineNumbers': [value: boolean]
}>()

const groups = computed<ToolGroup[]>(() => [
  {
    key: 'send',
    title: t('repeater.msgTools.groupSend'),
    icon: RiShareForwardLine,
    items: [
      { key: 'sendToRepeater', icon: RiSendPlaneLine, label: t('repeater.msgSection.sendToRepeater'), visible: props.showSendToRepeater && props.type === 'request', disabled: !props.hasMessage },
      { key: 'sendToIntruder', ddIcon: 'dd-intruder', label: t('repeater.msgSection.sendToIntruder'), visible: props.showSendToIntruder && props.type === 'request', disabled: !props.hasMessage },
      { key: 'applySession', ddIcon: 'dd-session', label: t('session.apply.label'), visible: props.showSessionApply && props.type === 'request', disabled: !props.hasMessage },
      { key: 'sendToDecoder', icon: RiBracesLine, label: t('repeater.msgSection.sendToDecoder'), disabled: !props.hasMessage },
      { key: 'sendToComparerLeft', icon: RiScalesLine, label: t('comparer.send.toLeft'), disabled: !props.hasMessage },
      { key: 'sendToComparerRight', icon: RiScalesLine, label: t('comparer.send.toRight'), disabled: !props.hasMessage }
    ]
  },
  {
    key: 'view',
    title: t('repeater.msgTools.groupView'),
    icon: RiEyeLine,
    items: [
      { key: 'toggleEol', icon: RiParagraph, label: t('repeater.msgSection.toggleEol'), disabled: props.textTogglesDisabled, checked: props.showEol },
      { key: 'toggleSoftWrap', icon: RiTextWrap, label: t('repeater.msgSection.toggleSoftWrap'), disabled: props.textTogglesDisabled, checked: props.softWrap },
      { key: 'toggleLineNumbers', icon: RiListOrdered, label: t('repeater.msgSection.toggleLineNumbers'), disabled: props.lineNumbersDisabled, checked: props.showLineNumbers },
      { key: 'openFontSettings', icon: RiQuillPenLine, label: t('repeater.msgSection.fontSettings') }
    ]
  },
  {
    key: 'export',
    title: t('repeater.msgTools.groupExport'),
    icon: RiDownloadLine,
    items: [
      { key: 'shotVisibleSave', icon: RiScreenshotLine, label: t('repeater.msgSection.shotVisibleSave'), disabled: props.shotDisabled },
      { key: 'shotVisibleCopy', icon: RiFileCopyLine, label: t('repeater.msgSection.shotVisibleCopy'), disabled: props.shotDisabled },
      { key: 'shotFullSave', icon: RiScreenshotLine, label: t('repeater.msgSection.shotFullSave'), disabled: props.shotDisabled },
      { key: 'shotFullCopy', icon: RiFileCopyLine, label: t('repeater.msgSection.shotFullCopy'), disabled: props.shotDisabled },
      { key: 'copy', icon: RiFileCopyLine, label: t('repeater.msgSection.copy'), disabled: !props.hasMessage },
      { key: 'download', icon: RiDownloadLine, label: t('repeater.msgSection.download'), disabled: !props.hasMessage }
    ]
  }
])

function onItem(item: ToolItem) {
  if (item.key === 'toggleEol') {
    emit('update:showEol', !props.showEol)
    return
  }
  if (item.key === 'toggleSoftWrap') {
    emit('update:softWrap', !props.softWrap)
    return
  }
  if (item.key === 'toggleLineNumbers') {
    emit('update:showLineNumbers', !props.showLineNumbers)
    return
  }
  emit('action', item.key)
  close()
}

const openKey = ref<string | null>(null)
const rootRef = ref<HTMLElement | null>(null)
const toggle = (key: string) => {
  openKey.value = openKey.value === key ? null : key
}
const close = () => {
  openKey.value = null
}
const onDocClick = (event: MouseEvent) => {
  if (rootRef.value && !rootRef.value.contains(event.target as Node)) close()
}
const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') close()
}

watch(openKey, value => {
  if (value) {
    document.addEventListener('click', onDocClick, true)
    document.addEventListener('keydown', onKeydown)
  } else {
    document.removeEventListener('click', onDocClick, true)
    document.removeEventListener('keydown', onKeydown)
  }
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick, true)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped src="./HttpMessageToolsPanel.styles.css"></style>
