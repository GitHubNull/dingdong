<template>
  <section class="trust-guide">
    <div class="guide-heading">
      <div>
        <span class="guide-eyebrow">{{ t('settings.certGuide.eyebrow') }}</span>
        <h3>{{ t('settings.certGuide.title') }}</h3>
        <p>{{ t(currentGuide.summaryKey) }}</p>
      </div>
      <div class="platform-tabs" role="tablist" :aria-label="t('settings.certGuide.tabsAria')">
        <button
          v-for="(guide, key) in certificateGuides"
          :key="key"
          type="button"
          role="tab"
          :aria-selected="platform === key"
          :class="{ active: platform === key }"
          @click="platform = key"
        >
          {{ guide.label }}
        </button>
      </div>
    </div>

    <div class="guide-grid">
      <article v-for="(step, index) in currentGuide.steps" :key="step.titleKey" class="guide-step">
        <span class="guide-index">{{ String(index + 1).padStart(2, '0') }}</span>
        <h4>{{ t(step.titleKey) }}</h4>
        <p>{{ t(step.descKey) }}</p>
        <div v-if="step.command" class="command-block">
          <code>{{ step.command }}</code>
          <button
            type="button"
            :title="t('settings.certGuide.copyCmd', { title: t(step.titleKey) })"
            :aria-label="t('settings.certGuide.copyCmd', { title: t(step.titleKey) })"
            @click="emit('copy', step.command)"
          >
            <DdCopy size="14" />
          </button>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed, ref } from 'vue'
import { DdCopy } from '@/components/ui/icon/ddCompatIcons'
import { certificateGuides, type CertificatePlatform } from './certificateGuides'

const platform = ref<CertificatePlatform>('linux')
const currentGuide = computed(() => certificateGuides[platform.value])
const emit = defineEmits<{
  copy: [command: string]
}>()
</script>

<style scoped>
.trust-guide {
  @apply rounded-xl border border-slate-200 bg-white p-5 shadow-sm;
}

.guide-heading {
  @apply flex flex-col gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-end lg:justify-between;
}

.guide-eyebrow {
  @apply text-[10px] font-semibold tracking-[0.18em] text-blue-500;
}

.guide-heading h3 {
  @apply mt-1 text-base font-semibold text-slate-800;
}

.guide-heading p {
  @apply mt-1.5 text-xs leading-5 text-slate-500;
}

.platform-tabs {
  @apply flex shrink-0 rounded-lg border border-slate-200 bg-slate-50 p-1;
}

.platform-tabs button {
  @apply rounded-md px-3 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800;
}

.platform-tabs button.active {
  @apply bg-white text-blue-600 shadow-sm ring-1 ring-slate-200;
}

.guide-grid {
  @apply mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4;
}

.guide-step {
  @apply flex min-w-0 flex-col rounded-lg border border-slate-100 bg-slate-50/70 p-4 transition-colors hover:border-blue-100 hover:bg-blue-50/40;
}

.guide-index {
  @apply text-[10px] font-semibold tracking-[0.16em] text-blue-400;
}

.guide-step h4 {
  @apply mt-2 text-xs font-semibold text-slate-700;
}

.guide-step > p {
  @apply mb-3 mt-1.5 flex-1 text-[11px] leading-5 text-slate-500;
}

.command-block {
  @apply mt-auto flex items-start gap-2 rounded-md border border-slate-200 bg-white p-2.5;
}

.command-block code {
  @apply min-w-0 flex-1 break-all font-mono text-[10px] leading-4 text-slate-600;
}

.command-block button {
  @apply shrink-0 rounded p-1 text-slate-400 transition-colors hover:bg-blue-50 hover:text-blue-600;
}
</style>
