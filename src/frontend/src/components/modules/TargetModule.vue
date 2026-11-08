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
import { ref } from 'vue'
import { RiFocus3Line, RiMapPinLine } from '@remixicon/vue'
import GTabs from '@/components/ui/navigation/GTabs.vue'

const { t } = useI18n()
import TargetScopePanel from '@/components/target/TargetScopePanel.vue'
import SiteMapPanel from '@/components/target/sitemap/SiteMapPanel.vue'

const activeTab = ref('scope')
const targetTabs = [
  { name: 'scope', label: t('target.module.scope'), icon: RiFocus3Line },
  { name: 'sitemap', label: t('target.module.sitemap'), icon: RiMapPinLine }
]
</script>

<style scoped>
.target-module,
.tab-content {
  @apply h-full w-full bg-gray-50;
}
</style>
