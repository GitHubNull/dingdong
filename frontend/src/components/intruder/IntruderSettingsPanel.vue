<template>
  <div class="settings-panel">
    <div class="panel-header">
      <span class="panel-title"><RiSettings3Line size="16" class="mr-1" />攻击设置</span>
    </div>

    <div class="intr-settings-body">
      <RequestHeadersSettings :running="running" />
      <ErrorHandlingSettings :running="running" />
      <AttackResultsSettings :running="running" />
      <AutoPauseSettings :running="running" />
      <GrepMatchSettings :running="running" />
      <GrepExtractSettings :running="running" />
      <GrepPayloadsSettings :running="running" />
      <RedirectionsSettings :running="running" />
      <HttpSettings :running="running" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { RiSettings3Line } from '@remixicon/vue'

import AttackResultsSettings from '@/components/intruder/settings/AttackResultsSettings.vue'
import AutoPauseSettings from '@/components/intruder/settings/AutoPauseSettings.vue'
import ErrorHandlingSettings from '@/components/intruder/settings/ErrorHandlingSettings.vue'
import GrepExtractSettings from '@/components/intruder/settings/GrepExtractSettings.vue'
import GrepMatchSettings from '@/components/intruder/settings/GrepMatchSettings.vue'
import GrepPayloadsSettings from '@/components/intruder/settings/GrepPayloadsSettings.vue'
import HttpSettings from '@/components/intruder/settings/HttpSettings.vue'
import RedirectionsSettings from '@/components/intruder/settings/RedirectionsSettings.vue'
import RequestHeadersSettings from '@/components/intruder/settings/RequestHeadersSettings.vue'

defineProps<{ running: boolean }>()
</script>

<style scoped>
.settings-panel {
  @apply flex flex-col h-full min-h-0 bg-white;
}

.panel-header {
  @apply flex items-center px-2 py-1.5 border-b border-gray-200 bg-gray-50;
}

.panel-title {
  @apply flex items-center text-xs font-semibold text-gray-700;
}
</style>

<style src="./settings/intruder-settings.css"></style>
