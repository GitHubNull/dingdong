<template>
  <div class="target-module">
    <GTabs v-model="activeTab" :tabs="targetTabs" compact>
      <div v-show="activeTab === 'scope'" class="tab-content">
        <TargetScopePanel />
      </div>
    </GTabs>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RiFocus3Line } from '@remixicon/vue'
import GTabs from '@/components/ui/navigation/GTabs.vue'
import TargetScopePanel from '@/components/target/TargetScopePanel.vue'

const activeTab = ref('scope')
const targetTabs = [{ name: 'scope', label: '目标域', icon: RiFocus3Line }]
</script>

<style scoped>
.target-module,
.tab-content {
  @apply h-full w-full bg-gray-50;
}
</style>
