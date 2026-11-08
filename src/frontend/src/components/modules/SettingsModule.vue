<template>
  <div class="settings-module">
    <!-- 使用BorderLayout布局设置模块 -->
    <BorderLayout
      :west-width="250"
      :hgap="4"
      :vgap="0"
      height="100%"
    >
      <!-- 左侧：设置分类菜单 -->
      <template #west>
        <div class="settings-menu-panel">
          <div class="menu-header">
            <h3 class="panel-title">
              <RiSettings3Line size="18" class="mr-2" />
              {{ $t('settings.categories') }}
            </h3>
          </div>
          
          <div class="menu-content">
            <div class="menu-group" v-for="group in settingsGroups" :key="group.name">
              <div class="group-title">{{ group.title }}</div>
              <div class="group-items">
                <button 
                  v-for="item in group.items"
                  :key="item.name"
                  class="menu-item"
                  :class="{ active: currentSetting === item.name }"
                  @click="selectSetting(item.name)"
                >
                  <component :is="getIconComponent(item.icon)" size="16" class="mr-2" />
                  <span>{{ item.title }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- 中间：设置内容区域 -->
      <template #center>
        <div class="settings-content-panel">
          <div class="panel-header">
            <h3 class="panel-title">
              <component :is="getIconComponent(currentSettingItem.icon)" size="18" class="mr-2" />
              {{ currentSettingTitle }}
            </h3>
            <div class="panel-actions">
              <button class="action-btn" @click="resetCurrentSettings">
                <RiArrowGoBackLine size="16" class="mr-1" />
                {{ $t('settings.reset') }}
              </button>
              <button class="action-btn primary" @click="saveSettings">
                <RiSaveLine size="16" class="mr-1" />
                {{ $t('settings.save') }}
              </button>
            </div>
          </div>
          
          <div class="panel-content">
            <!-- 动态渲染设置内容 -->
            <component 
              :is="currentSettingComponent" 
              v-model="settings[currentSetting as keyof typeof settings]"
              @change="handleSettingChange"
            />
          </div>
        </div>
      </template>
    </BorderLayout>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BorderLayout from '@/components/layout/swing/BorderLayout.vue'
import { RiSettings3Line, RiArrowGoBackLine, RiSaveLine } from '@remixicon/vue'
import { useSettingsForm } from './composables/useSettingsForm'
import { getIconComponent, getSettingsComponent } from './settingsRegistry'

const { t } = useI18n()
const {
  currentSetting,
  settings,
  settingsGroups: settingGroups,
  currentSettingItem,
  selectSetting,
  handleSettingChange,
  resetCurrentSettings,
  saveSettings
} = useSettingsForm()

const settingsGroups = computed(() => settingGroups.value.map(group => ({
  ...group,
  title: t(group.title),
  items: group.items.map(item => ({ ...item, title: t(item.title) }))
})))
const currentSettingTitle = computed(() => t(currentSettingItem.value.title))
const currentSettingComponent = computed(() =>
  getSettingsComponent(currentSettingItem.value.component)
)
</script>

<style scoped src="./SettingsModule.styles.css"></style>
