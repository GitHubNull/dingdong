<template>
  <GModal
    :model-value="modelValue"
    width="880px"
    :title="t('pipeline.hookMap.title')"
    compact-header
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="graph" class="hook-map-dialog">
      <p class="hook-map-subtitle">
        {{
          t('pipeline.hookMap.subtitle', {
            name: graph.name || graph.id,
            hook: t(`pipeline.hooks.${graph.hook}`),
            direction: t(`pipeline.direction.${graph.direction}`)
          })
        }}
      </p>

      <div class="hook-map scrollbar-thin">
        <div class="hook-map__grid">
          <div class="hook-map__phase hook-map__phase--send">
            {{ t('pipeline.hookMap.phaseSend') }}
          </div>
          <div class="hook-map__phase hook-map__phase--receive">
            {{ t('pipeline.hookMap.phaseReceive') }}
          </div>

          <div class="hook-map__endpoint hook-map__endpoint--wire">
            <RiServerLine size="18" />
            <span class="hook-map__endpoint-name">{{ t('pipeline.hookMap.endpointWire') }}</span>
            <span class="hook-map__endpoint-sub">{{ t('pipeline.hookMap.endpointWireSub') }}</span>
          </div>

          <div
            v-for="(step, index) in steps"
            :key="step.hook"
            class="hook-map__node"
            :class="{
              'hook-map__node--current': step.hook === currentHook,
              'hook-map__node--leads-current': steps[index + 1]?.hook === currentHook,
              'hook-map__node--preview': step.hook === previewHook && step.hook !== currentHook,
              'hook-map__node--reserved': !step.live
            }"
            :style="{ '--hook-color': HOOK_COLORS[step.hook] }"
            role="button"
            tabindex="0"
            :aria-label="t(`pipeline.hooks.${step.hook}`)"
            @click="previewHook = step.hook"
            @keydown.enter.space.prevent="previewHook = step.hook"
          >
            <span v-if="step.hook === currentHook" class="hook-map__current-tag">
              {{ t('pipeline.hookMap.currentBadge') }}
            </span>
            <svg v-if="step.hook === currentHook" class="hook-map__ants" aria-hidden="true">
              <rect x="1.5" y="1.5" rx="8" />
            </svg>
            <div class="hook-map__node-head">
              <span class="hook-map__dot" />
              <span class="hook-map__node-name">{{ t(`pipeline.hooks.${step.hook}`) }}</span>
            </div>
            <span class="hook-map__node-role">
              {{ t(`pipeline.hookMap.steps.${step.hook}.role`) }}
            </span>
            <span
              class="hook-map__node-status"
              :class="{ 'hook-map__node-status--live': step.live }"
            >
              {{ step.live ? t('pipeline.hookMap.liveBadge') : t('pipeline.hookMap.reservedBadge') }}
            </span>
          </div>

          <div class="hook-map__endpoint hook-map__endpoint--ui">
            <RiComputerLine size="18" />
            <span class="hook-map__endpoint-name">{{ t('pipeline.hookMap.endpointUi') }}</span>
            <span class="hook-map__endpoint-sub">{{ t('pipeline.hookMap.endpointUiSub') }}</span>
          </div>
        </div>
      </div>

      <div class="hook-map__loop">
        <RiLoopLeftLine size="14" />
        <span>{{ t('pipeline.hookMap.loopHint') }}</span>
      </div>

      <div class="hook-detail" :style="{ '--hook-color': HOOK_COLORS[previewHook] }">
        <div class="hook-detail__head">
          <span class="hook-detail__dot" />
          <strong class="hook-detail__name">{{ t(`pipeline.hooks.${previewHook}`) }}</strong>
          <code class="hook-detail__key">{{ previewHook }}</code>
          <span class="hook-detail__pos">
            {{ t('pipeline.hookMap.stepPos', { index: previewStep.index + 1, total: steps.length }) }}
          </span>
          <span
            class="hook-detail__badge"
            :class="previewStep.live ? 'hook-detail__badge--live' : 'hook-detail__badge--reserved'"
          >
            {{ previewStep.live ? t('pipeline.hookMap.liveBadge') : t('pipeline.hooks.notLive') }}
          </span>
          <template v-if="isCurrentPreview">
            <span
              class="hook-detail__badge"
              :class="graph.enabled ? 'hook-detail__badge--live' : 'hook-detail__badge--reserved'"
            >
              {{
                graph.enabled
                  ? t('pipeline.hookMap.graphEnabled')
                  : t('pipeline.hookMap.graphDisabled')
              }}
            </span>
            <span class="hook-detail__badge hook-detail__badge--reserved">
              {{ t('pipeline.hookMap.graphDirection', { direction: t(`pipeline.direction.${graph.direction}`) }) }}
            </span>
          </template>
          <button
            v-else
            type="button"
            class="hook-detail__back"
            @click="previewHook = currentHook"
          >
            {{ t('pipeline.hookMap.backToCurrent') }}
          </button>
        </div>

        <div class="hook-detail__body">
          <div class="hook-detail__col">
            <div class="hook-detail__section">
              <div class="hook-detail__label">{{ t('pipeline.hookMap.sectionWhen') }}</div>
              <p class="hook-detail__text">{{ t(`pipeline.hookMap.steps.${previewHook}.when`) }}</p>
            </div>
            <div class="hook-detail__section">
              <div class="hook-detail__label">{{ t('pipeline.hookMap.sectionData') }}</div>
              <p class="hook-detail__text">{{ t(`pipeline.hookMap.steps.${previewHook}.data`) }}</p>
            </div>
          </div>
          <div class="hook-detail__col">
            <div class="hook-detail__section">
              <div class="hook-detail__label">{{ t('pipeline.hookMap.sectionTasks') }}</div>
              <ul class="hook-detail__tasks">
                <li v-for="key in taskKeys" :key="key">
                  <RiArrowRightSLine size="13" />
                  <span>{{ t(`pipeline.hookMap.steps.${previewHook}.${key}`) }}</span>
                </li>
              </ul>
            </div>
            <div class="hook-detail__tip">
              <strong>{{ t('pipeline.hookMap.sectionTip') }}：</strong>
              {{ t(`pipeline.hookMap.steps.${previewHook}.tip`) }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <GButton variant="primary" size="sm" @click="emit('update:modelValue', false)">
        {{ t('pipeline.hookMap.close') }}
      </GButton>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiArrowRightSLine, RiComputerLine, RiLoopLeftLine, RiServerLine } from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import type { HookPoint, PipelineGraph } from '@/services/api/pipelineTypes'
import { HOOK_COLORS } from './nodeCatalog'
import { HOOK_MAP_STEPS, hookStep } from './hookMap'

const props = defineProps<{
  modelValue: boolean
  graph: PipelineGraph | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const { t } = useI18n()
const steps = HOOK_MAP_STEPS
const taskKeys = ['task1', 'task2', 'task3'] as const
const previewHook = ref<HookPoint>(props.graph?.hook ?? 'preSend')

watch(
  () => [props.modelValue, props.graph?.hook] as const,
  ([open, hook]) => {
    if (open && hook) previewHook.value = hook
  },
  { immediate: true }
)

const currentHook = computed(() => props.graph?.hook ?? 'preSend')
const previewStep = computed(() => hookStep(previewHook.value))
const isCurrentPreview = computed(() => previewHook.value === currentHook.value)
</script>

<style scoped src="./PipelineHookMapDialog.styles.css"></style>
