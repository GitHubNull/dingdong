<template>
  <Transition name="project-operation">
    <div
      v-if="state"
      class="project-operation"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
    >
      <div class="project-operation__card">
        <GSpinner size="32" />
        <div class="project-operation__body">
          <div class="project-operation__title">{{ title }}</div>
          <div class="project-operation__stage">{{ stageText }}</div>
          <div
            class="project-operation__track"
            :class="{ indeterminate: !hasProgress }"
            role="progressbar"
            :aria-valuenow="hasProgress ? state.progress : undefined"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div class="project-operation__bar" :style="{ width: barWidth }"></div>
          </div>
          <div class="project-operation__hint">
            {{ hasProgress ? `${state.progress}%` : t('common.project.progress.preparing') }}
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import GSpinner from 'dingdong-ui/components/feedback/GSpinner.vue'
import { projectStore } from '@/stores/project'

const { t, te } = useI18n()
const state = projectStore.operation
const hasProgress = computed(() => (state.value?.progress ?? 0) > 0)
const barWidth = computed(() => `${state.value?.progress ?? 0}%`)

const title = computed(() => {
  const operation = state.value?.operation
  if (!operation) return ''
  const key = `common.project.progress.title.${operation}`
  return te(key) ? t(key) : t('common.project.progress.title.default')
})

const stageText = computed(() => {
  const stage = state.value?.stage
  if (!stage) return t('common.project.progress.stages.preparing')
  const key = `common.project.progress.stages.${stage}`
  return te(key) ? t(key) : t('common.project.progress.stages.preparing')
})
</script>

<style scoped>
.project-operation {
  @apply fixed inset-0 z-[4000] flex items-center justify-center;
  background: rgba(15, 23, 42, 0.45);
}

.project-operation__card {
  @apply flex min-w-80 max-w-md items-start gap-4 rounded-xl bg-white p-5 text-gray-800 shadow-2xl;
}

.project-operation__body {
  @apply flex min-w-0 flex-1 flex-col gap-1.5;
}

.project-operation__title {
  @apply text-sm font-semibold;
}

.project-operation__stage {
  @apply truncate text-xs text-gray-500;
}

.project-operation__track {
  @apply mt-1 h-2 overflow-hidden rounded-full bg-gray-100;
}

.project-operation__bar {
  @apply h-full rounded-full bg-blue-600 transition-all duration-300;
}

.project-operation__track.indeterminate .project-operation__bar {
  width: 40% !important;
  animation: project-operation-slide 1.1s ease-in-out infinite;
}

.project-operation__hint {
  @apply text-right text-[11px] text-gray-400;
}

.project-operation-enter-active,
.project-operation-leave-active {
  @apply transition-opacity duration-200;
}

.project-operation-enter-from,
.project-operation-leave-to {
  @apply opacity-0;
}

@keyframes project-operation-slide {
  0% {
    transform: translateX(-110%);
  }

  100% {
    transform: translateX(260%);
  }
}
</style>
