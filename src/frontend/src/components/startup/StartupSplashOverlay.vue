<template>
  <Teleport to="body">
    <div v-if="visible" class="startup-floating-overlay" @click.self="startupAnimationStore.requestSkip()">
      <StartupSplashStage :key="activeStyle" />
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { startupAnimationStore } from '@/stores/startupAnimation'
import StartupSplashStage from './StartupSplashStage.vue'
const { visible, activeStyle } = startupAnimationStore
</script>
