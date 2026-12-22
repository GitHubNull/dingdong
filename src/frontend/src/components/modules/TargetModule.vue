<template>
  <div class="target-module">
    <GTabs v-model="activeTab" :tabs="targetTabs" compact>
      <div v-show="activeTab === 'scope'" class="tab-content">
        <TargetScopePanel />
      </div>
      <div v-show="activeTab === 'sitemap'" class="tab-content">
        <SiteMapPanel :active="activeTab === 'sitemap'" />
      </div>
    </GTabs>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import GTabs from 'dingdong-ui/components/navigation/GTabs.vue'
import { ddIconComponent } from '@/components/ui/icon/ddIconComponent'
import { targetViewStore } from '@/stores/targetView'

const { t } = useI18n()
import TargetScopePanel from '@/components/target/TargetScopePanel.vue'
import SiteMapPanel from '@/components/target/sitemap/SiteMapPanel.vue'

const activeTab = targetViewStore.activeTab
const targetTabs = [
  { name: 'scope', label: t('target.module.scope'), icon: ddIconComponent('dd-scope') },
  { name: 'sitemap', label: t('target.module.sitemap'), icon: ddIconComponent('dd-sitemap') }
]
</script>

<style scoped>
.target-module,
.tab-content {
  @apply h-full w-full bg-gray-50;
}
</style>
