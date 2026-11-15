<template>
  <div class="intercept-header">
    <div class="header-left">
      <!-- 拦截开关 -->
      <button 
        :class="[
          'intercept-toggle',
          interceptEnabled ? 'enabled' : 'disabled'
        ]"
        @click="$emit('toggle')"
      >
        <RiPauseLine v-if="interceptEnabled" size="16" class="mr-2" />
        <RiPlayLine v-else size="16" class="mr-2" />
        {{ t('proxy.intercept.interceptToggle', { state: interceptEnabled ? t('proxy.intercept.stateOn') : t('proxy.intercept.stateOff') }) }}
      </button>
      
      <!-- 状态信息 -->
      <div class="status-info">
        <span v-if="selectedRequest" class="selected-text">
          {{ t('proxy.intercept.selectedPrefix') }} {{ selectedRequest.method }} {{ truncateUrl(selectedRequest.url) }}
        </span>
      </div>
    </div>
    
    <div class="header-right">
      <!-- 拦截规则配置入口 -->
      <button
        class="rules-icon-btn"
        @click="$emit('open-rules')"
        :title="t('proxy.intercept.rules.title')"
        :aria-label="t('proxy.intercept.rules.title')"
        type="button"
      >
        <RiFileList3Line size="16" />
        <span v-if="rulesCount > 0" class="rules-badge">{{ rulesCount }}</span>
      </button>

      <!-- 布局切换按钮组 -->
      <div class="layout-controls">
        <button 
          :class="[
            'layout-btn',
            layoutDirection === 'horizontal' ? 'active' : ''
          ]"
          @click="$emit('set-layout', 'horizontal')"
          :title="t('proxy.intercept.layoutLeft')"
          :aria-label="t('proxy.intercept.layoutLeft')"
          type="button"
        >
          <RiLayoutColumnLine size="16" />
        </button>
        <button 
          :class="[
            'layout-btn',
            layoutDirection === 'vertical' ? 'active' : ''
          ]"
          @click="$emit('set-layout', 'vertical')"
          :title="t('proxy.intercept.layoutTop')"
          :aria-label="t('proxy.intercept.layoutTop')"
          type="button"
        >
          <RiLayoutRowLine size="16" />
        </button>
      </div>
      
      <!-- 分割线 -->
      <div class="divider"></div>
      
      <!-- 单个请求操作 -->
      <div class="selected-request-actions">
        <button 
          class="action-btn selected-btn" 
          @click="$emit('forward-selected')" 
          :disabled="!hasSelection"
          :title="t('proxy.intercept.forwardSelectedTitle')"
        >
          <RiSendPlaneLine size="16" class="mr-1" />
          {{ t('proxy.intercept.forwardSelected') }}
        </button>
        
        <button 
          class="action-btn selected-btn" 
          @click="$emit('drop-selected')" 
          :disabled="!hasSelection"
          :title="t('proxy.intercept.dropSelectedTitle')"
        >
          <RiCloseLine size="16" class="mr-1" />
          {{ t('proxy.intercept.dropSelected') }}
        </button>
        
        <button 
          class="action-btn selected-btn" 
          @click="$emit('modify-selected')" 
          :disabled="!hasSelection"
          :title="t('proxy.intercept.modifySelectedTitle')"
        >
          <RiEditLine size="16" class="mr-1" />
          {{ t('proxy.intercept.modifySelected') }}
        </button>
      </div>
      
      <!-- 分割线 -->
      <div class="divider"></div>
      
      <!-- 批量操作 -->
      <button class="action-btn" @click="$emit('forward-all')" :disabled="queueLength === 0">
        <RiArrowRightLine size="16" class="mr-1" />
        {{ t('proxy.intercept.forwardAll') }}
      </button>
      
      <button class="action-btn" @click="$emit('drop-all')" :disabled="queueLength === 0">
        <RiDeleteBinLine size="16" class="mr-1" />
        {{ t('proxy.intercept.dropAll') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import {
  RiPauseLine,
  RiPlayLine,
  RiArrowRightLine,
  RiDeleteBinLine,
  RiFileList3Line,
  RiEditLine,
  RiSendPlaneLine,
  RiCloseLine,
  RiLayoutRowLine,
  RiLayoutColumnLine
} from '@remixicon/vue'

interface Props {
  interceptEnabled: boolean
  queueLength: number
  selectedRequest: { method: string; url: string } | null
  hasSelection: boolean
  layoutDirection: 'horizontal' | 'vertical'
  rulesCount: number
}

defineProps<Props>()

const { t } = useI18n()

defineEmits<{
  toggle: []
  'set-layout': [direction: 'horizontal' | 'vertical']
  'forward-selected': []
  'drop-selected': []
  'modify-selected': []
  'forward-all': []
  'drop-all': []
  'open-rules': []
}>()

const truncateUrl = (url: string, maxLength: number = 50): string => {
  if (url.length <= maxLength) return url
  return url.substring(0, maxLength) + '...'
}
</script>

<style scoped src="./InterceptPanelHeader.styles.css"></style>
