<template>
  <div class="target-module">
    <GTabs v-model="activeTab" :tabs="targetTabs" compact>
      <GViewStack :model-value="activeTab" class="target-view-stack">
        <GViewStackItem name="scope" class="tab-content">
          <TargetScopePanel />
        </GViewStackItem>
        <GViewStackItem name="sitemap" class="tab-content">
          <SiteMapPanel :active="activeTab === 'sitemap'" />
        </GViewStackItem>
      </GViewStack>
    </GTabs>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import GTabs from 'dingdong-ui/components/navigation/GTabs.vue'
import GViewStack from 'dingdong-ui/components/layout/GViewStack.vue'
import GViewStackItem from 'dingdong-ui/components/layout/GViewStackItem.vue'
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

.target-view-stack {
  @apply h-full w-full;
  grid-template-rows: minmax(0, 1fr);
  align-content: stretch;
}
</style>
