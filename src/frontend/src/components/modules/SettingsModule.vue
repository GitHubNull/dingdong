<template>
  <div class="settings-module">
    <BorderLayout
      :west-width="250"
      :hgap="4"
      :vgap="0"
      height="100%"
    >
      <template #west>
        <SettingsSidebar
          :groups="visibleGroups"
          :current="currentSetting"
          :scope-filter="scopeFilter"
          :search-query="searchQuery"
          :collapsed-groups="collapsedGroups"
          @select="selectSetting"
          @update:scope-filter="scopeFilter = $event"
          @update:query="searchQuery = $event"
          @expand-all="expandAll"
          @collapse-all="collapseAll"
          @toggle-group="toggleGroup"
          @submit-first="selectFirstMatch"
        />
      </template>

      <template #center>
        <div class="settings-content-panel">
          <div class="panel-header">
            <div class="panel-heading">
              <h3 class="panel-title">
                <component :is="getIconComponent(currentItem.icon)" size="18" class="mr-2" />
                {{ t(currentItem.title) }}
              </h3>
              <span class="scope-badge" :class="currentItem.scopes.includes('project') ? 'both' : 'user'">
                {{ scopeBadgeLabel }}
              </span>
            </div>
            <div class="panel-actions">
              <button class="action-btn" @click="transferMode = 'import'">
                <DdUpload size="16" class="mr-1" />
                {{ t('settings.transfer.import') }}
              </button>
              <button class="action-btn" @click="transferMode = 'export'">
                <DdDownload size="16" class="mr-1" />
                {{ t('settings.transfer.export') }}
              </button>
            </div>
          </div>

          <div class="panel-content">
            <component
              :is="currentComponent"
              v-if="currentComponent"
              :key="`${currentSetting}:${refreshKey}`"
            />
            <div v-else class="menu-empty">
              <GEmpty size="small" :description="t('settings.page.missing')" />
            </div>
          </div>
        </div>
      </template>
    </BorderLayout>

    <SettingsTransfer v-model="transferMode" @imported="handleImported" />
  </div>
</template>

<script setup lang="ts">
import { computed, provide, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdDownload, DdUpload } from '@/components/ui/icon/ddCompatIcons'
import BorderLayout from '@/components/layout/swing/BorderLayout.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import SettingsSidebar from './settings/SettingsSidebar.vue'
import SettingsTransfer from './settings/SettingsTransfer.vue'
import { navigationStore } from '@/stores/navigation'
import { refreshAfterSettingsImport } from './settings/refreshAfterImport'
import { SETTINGS_DEFAULT_SCOPE } from './settings/settingsContext'
import { SETTING_GROUPS, type ScopeFilter, type SettingItem } from './settingsConfig'
import { getIconComponent, getSettingsComponent } from './settingsRegistry'
import { filterGroupsByScope, filterSettingGroups } from './settingsSearch'

const { t, te } = useI18n()

const scopeFilter = ref<ScopeFilter>('all')
const searchQuery = ref('')
const currentSetting = ref('proxy')
const collapsedGroups = ref<string[]>([])
const refreshKey = ref(0)
const transferMode = ref<'export' | 'import' | null>(null)

provide(
  SETTINGS_DEFAULT_SCOPE,
  computed(() => (scopeFilter.value === 'project' ? 'project' : 'user'))
)

function keywordList(name: string): string[] {
  const key = `settings.itemKeywords.${name}`
  return te(key) ? t(key).split(/\s+/).filter(Boolean) : []
}

const translatedGroups = computed(() =>
  SETTING_GROUPS.map((group) => ({
    name: group.name,
    title: t(group.title),
    items: group.items.map((item) => ({
      name: item.name,
      title: t(item.title),
      icon: item.icon,
      scopes: item.scopes,
      keywords: keywordList(item.name)
    }))
  }))
)

const visibleGroups = computed(() =>
  filterSettingGroups(
    filterGroupsByScope(translatedGroups.value, scopeFilter.value),
    searchQuery.value
  )
)

watch(
  visibleGroups,
  (groups) => {
    const names = groups.flatMap((group) => group.items.map((item) => item.name))
    if (names.length && !names.includes(currentSetting.value)) currentSetting.value = names[0]
  },
  { immediate: true }
)

watch(
  () => navigationStore.requestedSetting.value,
  () => {
    const request = navigationStore.consumeSettingsRequest()
    if (!request) return
    const group = SETTING_GROUPS.find((item) => item.items.some((setting) => setting.name === request.name))
    if (!group) return
    scopeFilter.value = 'all'
    searchQuery.value = ''
    collapsedGroups.value = collapsedGroups.value.filter((name) => name !== group.name)
    currentSetting.value = request.name
  },
  { immediate: true }
)

const allItems = computed<SettingItem[]>(() => SETTING_GROUPS.flatMap((group) => group.items))

const currentItem = computed<SettingItem>(
  () => allItems.value.find((item) => item.name === currentSetting.value) ?? allItems.value[0]
)

const currentComponent = computed(() => getSettingsComponent(currentItem.value.component))

const scopeBadgeLabel = computed(() =>
  currentItem.value.scopes.includes('project')
    ? t('settings.scope.badgeUserProject')
    : t('settings.scope.badgeUser')
)

function selectSetting(name: string): void {
  currentSetting.value = name
}

function selectFirstMatch(): void {
  const first = visibleGroups.value[0]?.items[0]
  if (first) selectSetting(first.name)
}

function expandAll(): void {
  collapsedGroups.value = []
}

function collapseAll(): void {
  collapsedGroups.value = visibleGroups.value.map((group) => group.name)
}

function toggleGroup(name: string): void {
  collapsedGroups.value = collapsedGroups.value.includes(name)
    ? collapsedGroups.value.filter((item) => item !== name)
    : [...collapsedGroups.value, name]
}

function handleImported(): void {
  refreshKey.value += 1
  void refreshAfterSettingsImport()
}
</script>

<style scoped src="./SettingsModule.styles.css"></style>