<!--
  重放器工具栏组件
  包含发送/取消按钮、视图切换、字体设置等
-->
<template>
  <div class="repeater-toolbar">
    <!-- 左侧重放控制 -->
    <div class="toolbar-left">
      <div class="replay-controls">
        <button 
          class="replay-btn send-btn" 
          @click="$emit('send-request')"
          :disabled="!hasRequest || isReplaying"
          :title="t('repeater.toolbar.sendTitle')"
        >
          <RiSendPlaneLine size="14" />
          <span>{{ isReplaying ? t('repeater.toolbar.sending') : t('repeater.toolbar.send') }}</span>
        </button>
        <button
          class="replay-btn cancel-btn"
          @click="$emit('cancel-request')"
          :disabled="!isReplaying"
          :title="t('repeater.toolbar.cancelTitle')"
        >
          <RiCloseLine size="14" />
          <span>{{ t('repeater.toolbar.cancel') }}</span>
        </button>
      </div>
    </div>
    
    <!-- 右侧视图控制 -->
    <div class="toolbar-right">
      <!-- 字体设置 -->
      <button 
        class="view-mode-btn font-settings-btn"
        @click="$emit('font-settings')"
        :title="t('repeater.toolbar.fontTitle')"
      >
        <RiQuillPenLine size="14" />
        <span class="font-icon-text">A</span>
      </button>
      
      <!-- 视图模式切换 -->
      <div class="view-mode-controls">
        <button 
          class="view-mode-btn view-btn"
          :class="{ 'active': viewMode === 'tabs' }"
          @click="$emit('view-mode-change', 'tabs')"
          :title="t('repeater.toolbar.tabsView')"
        >
          <RiWindowLine size="14" />
        </button>
        <button 
          class="view-mode-btn view-btn"
          :class="{ 'active': viewMode === 'vertical' }"
          @click="$emit('view-mode-change', 'vertical')"
          :title="t('repeater.toolbar.verticalView')"
        >
          <RiLayoutRowLine size="14" />
        </button>
        <button 
          class="view-mode-btn view-btn"
          :class="{ 'active': viewMode === 'horizontal' }"
          @click="$emit('view-mode-change', 'horizontal')"
          :title="t('repeater.toolbar.horizontalView')"
        >
          <RiLayoutColumnLine size="14" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RiSendPlaneLine, RiCloseLine, RiQuillPenLine, RiWindowLine, RiLayoutRowLine, RiLayoutColumnLine } from '@remixicon/vue'

const { t } = useI18n()

interface Props {
  hasRequest: boolean
  isReplaying: boolean
  viewMode: 'tabs' | 'vertical' | 'horizontal'
}

interface Emits {
  (e: 'send-request'): void
  (e: 'cancel-request'): void
  (e: 'font-settings'): void
  (e: 'view-mode-change', mode: 'tabs' | 'vertical' | 'horizontal'): void
}

defineProps<Props>()
defineEmits<Emits>()
</script>

<style scoped src="./RepeaterToolbar.styles.css"></style>