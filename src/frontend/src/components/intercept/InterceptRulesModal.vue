<template>
  <GModal
    :model-value="visible"
    :title="t('proxy.intercept.rules.title')"
    :width="980"
    :height="660"
    body-class="g-modal__body--flush"
    :close-on-escape="!nestedOpen"
    @update:model-value="handleVisibleChange"
  >
    <div class="rules-modal">
      <div class="rules-tabs">
        <button
          v-for="tab in tabs"
          :key="tab.name"
          type="button"
          :class="['rules-tab', { active: activeTab === tab.name }]"
          @click="activeTab = tab.name"
        >
          {{ tab.label }}
        </button>
        <span class="rules-count">{{ enabledCount }}</span>
      </div>

      <div class="rules-body">
        <template v-if="activeTab !== 'websocket'">
          <div class="section-header">
            <div class="section-heading">
              <h4>{{ activeTab === 'request' ? t('proxy.intercept.rules.requestSectionTitle') : t('proxy.intercept.rules.responseSectionTitle') }}</h4>
              <p>{{ t('proxy.intercept.rules.sectionHint') }}</p>
            </div>
            <GSwitch
              :model-value="activeSection.enabled"
              @update:model-value="setSectionEnabled(activePhase, $event)"
            >
              {{ t('proxy.intercept.rules.sectionToggle') }}
            </GSwitch>
          </div>

          <div v-if="!interceptEnabled" class="global-off">
            <RiErrorWarningLine size="16" />
            {{ t('proxy.intercept.rules.globalOff') }}
          </div>

          <InterceptRuleTable
            :section="activeSection"
            :phase="activePhase"
            :selected-id="selectedIds[activePhase]"
            :first-enabled-id="firstEnabledId(activePhase)"
            @add="openAdd(activePhase)"
            @edit="onEdit"
            @remove="removeSelected"
            @select="selectRule"
            @toggle="toggleRule"
            @up="moveSelected(-1)"
            @down="moveSelected(1)"
          />
        </template>

        <div v-else class="ws-panel">
          <div class="ws-row">
            <div class="ws-text">
              <h4>{{ t('proxy.intercept.rules.ws.c2s') }}</h4>
              <p>{{ t('proxy.intercept.rules.ws.c2sHint') }}</p>
            </div>
            <GSwitch v-model="draft.websocket.interceptClientToServer" />
          </div>
          <div class="ws-row">
            <div class="ws-text">
              <h4>{{ t('proxy.intercept.rules.ws.s2c') }}</h4>
              <p>{{ t('proxy.intercept.rules.ws.s2cHint') }}</p>
            </div>
            <GSwitch v-model="draft.websocket.interceptServerToClient" />
          </div>
          <div class="ws-row">
            <div class="ws-text">
              <h4>{{ t('proxy.intercept.rules.ws.onlyInScope') }}</h4>
              <p>{{ t('proxy.intercept.rules.ws.onlyInScopeHint') }}</p>
            </div>
            <GSwitch v-model="draft.websocket.onlyInScope" />
          </div>
          <p class="ws-note">{{ t('proxy.intercept.rules.ws.note') }}</p>
        </div>

        <div class="editing-options">
          <span class="editing-title">{{ t('proxy.intercept.rules.editing.title') }}</span>
          <div class="editing-switches">
            <GSwitch v-model="draft.editing.updateContentLengthOnRequest" size="small">
              {{ t('proxy.intercept.rules.editing.requestCL') }}
            </GSwitch>
            <GSwitch v-model="draft.editing.updateContentLengthOnResponse" size="small">
              {{ t('proxy.intercept.rules.editing.responseCL') }}
            </GSwitch>
          </div>
          <span class="editing-hint">{{ t('proxy.intercept.rules.editing.hint') }}</span>
        </div>
      </div>
    </div>

    <template #footer>
      <span v-if="localError || saveError" class="footer-error">{{ localError || saveError }}</span>
      <button type="button" class="footer-btn" @click="emit('close')">
        {{ t('proxy.intercept.rules.cancel') }}
      </button>
      <button type="button" class="footer-btn primary" @click="save">
        {{ t('proxy.intercept.rules.save') }}
      </button>
    </template>

    <InterceptRuleEditorModal
      v-model="editorOpen"
      :rule="editingRule"
      :phase="editingPhase"
      :is-first-enabled="editFirstEnabled"
      :editing-existing="editingExisting"
      @save="saveEditing"
    />
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GModal from '@/components/ui/feedback/GModal.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import InterceptRuleTable from './InterceptRuleTable.vue'
import InterceptRuleEditorModal from './InterceptRuleEditorModal.vue'
import { useNestedModalGuard } from '@/components/intruder/useNestedModalGuard'
import { cloneInterceptConfig } from '@/components/panels/composables/interceptConfigMapper'
import { useInterceptRulesDraft } from './composables/useInterceptRulesDraft'
import type { InterceptConfig } from '@/services/api'
import { RiErrorWarningLine } from '@remixicon/vue'

const props = defineProps<{
  visible: boolean
  config: InterceptConfig
  saveError?: string
  interceptEnabled: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [config: InterceptConfig]
}>()

const { t } = useI18n()
const { nestedOpen } = useNestedModalGuard()
const localError = ref('')

const {
  draft,
  activeTab,
  selectedIds,
  editorOpen,
  editingRule,
  editingPhase,
  editingExisting,
  editFirstEnabled,
  reset,
  sectionOf,
  tabPhase,
  firstEnabledId,
  openAdd,
  openEdit,
  saveEditing,
  selectRule,
  removeSelected,
  moveSelected,
  toggleRule,
  setSectionEnabled,
  validate
} = useInterceptRulesDraft(() => props.config)

const tabs = computed(() => [
  { name: 'request', label: t('proxy.intercept.rules.tabs.request') },
  { name: 'response', label: t('proxy.intercept.rules.tabs.response') },
  { name: 'websocket', label: t('proxy.intercept.rules.tabs.websocket') }
] as const)

const activePhase = computed(() => tabPhase(activeTab.value))
const activeSection = computed(() => sectionOf(activePhase.value))
const enabledCount = computed(
  () => [...draft.value.request.rules, ...draft.value.response.rules].filter(rule => rule.enabled).length
)

watch(() => props.visible, visible => {
  if (!visible) return
  reset()
  localError.value = ''
})

const handleVisibleChange = (visible: boolean) => {
  if (!visible) emit('close')
}

const onEdit = (id: string) => {
  selectRule(id)
  openEdit()
}

const save = () => {
  localError.value = validate()
  if (localError.value) return
  emit('save', cloneInterceptConfig(draft.value))
}
</script>

<style scoped src="./InterceptRulesModal.styles.css"></style>
