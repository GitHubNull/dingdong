<!--
  报文区标题行内容：请求/响应信息 + 分组工具入口
  分栏/标签页宿主下经 Teleport 挂进标题行（inTitle），其余宿主原地渲染
-->
<template>
  <div class="message-header" :class="{ 'in-title': inTitle }">
    <div v-if="type === 'request'" class="request-line">
      <span class="method" :class="message ? getMethodClass(message.method) : 'method-empty'">
        {{ message ? message.method : '---' }}
      </span>
      <span class="url" :title="requestLineTarget">
        {{ message ? requestLineTarget : t('repeater.msgSection.noSelection') }}
      </span>
      <span class="protocol">HTTP/1.1</span>
    </div>
    <div v-else class="response-line">
      <span class="protocol">HTTP/1.1</span>
      <span class="status" :class="message ? getStatusClass(message.statusCode) : 'status-empty'">
        {{ message ? `${message.statusCode} ${statusText}` : '---' }}
      </span>
    </div>

    <div class="header-actions">
      <HttpMessageToolsPanel
        :show-eol="showEol"
        :soft-wrap="softWrap"
        :show-line-numbers="showLineNumbers"
        :type="type"
        :has-message="!!message"
        :show-send-to-repeater="showSendToRepeater"
        :show-send-to-intruder="showSendToIntruder"
        :show-session-apply="showSessionApply"
        :text-toggles-disabled="textTogglesDisabled"
        :line-numbers-disabled="lineNumbersDisabled"
        :shot-disabled="shotDisabled"
        @update:show-eol="emit('update:showEol', $event)"
        @update:soft-wrap="emit('update:softWrap', $event)"
        @update:show-line-numbers="emit('update:showLineNumbers', $event)"
        @action="emit('action', $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { RequestItem } from '../../services/api'
import { getMethodClass, getStatusClass } from '../../utils/request-utils'
import HttpMessageToolsPanel from './HttpMessageToolsPanel.vue'

const { t } = useI18n()

interface Props {
  message: RequestItem | null
  type: 'request' | 'response'
  statusText: string
  requestLineTarget: string
  /** 挂在宿主标题行内：去掉自带背景/边框并占满剩余宽度 */
  inTitle?: boolean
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

withDefaults(defineProps<Props>(), {
  inTitle: false,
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
</script>

<style scoped src="./HttpMessageSectionHeader.styles.css"></style>
