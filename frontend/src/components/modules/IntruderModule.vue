<template>
  <div class="intruder-module">
    <ResizableIntruderLayout>
      <template #editor>
        <div class="pane positions-pane">
          <div class="pane-header">
            <span class="pane-title"><RiCrosshairLine size="16" class="mr-1" />位置（Positions）</span>
          </div>
          <IntruderPositionsBar
            :attack-type="state.attackType.value"
            :position-count="state.positions.value.length"
            :running="store.running.value"
            @update:attack-type="state.attackType.value = $event"
            @auto-mark="state.autoMark()"
            @clear-marks="state.clearMarks()"
            @add-mark="handleAddMark"
          />
          <IntruderTemplateEditor
            ref="editorRef"
            :text="state.templateText.value"
            :markers="state.markers.value"
            :readonly="store.running.value"
            @update:text="state.setTemplate($event)"
          />
          <div v-if="notice" class="notice-bar">{{ notice }}</div>
        </div>
      </template>

      <template #results>
        <div class="pane results-pane">
          <IntruderControlBar
            :running="store.running.value"
            :paused="store.paused.value"
            :auto-paused="store.autoPaused.value"
            :done="store.done.value"
            :total="store.total.value"
            :error-count="store.errorCount.value"
            :finish-reason="store.finishReason.value"
            :position-count="state.positions.value.length"
            :results-count="store.results.value.length"
            @start="handleStart"
            @pause="attack.pause()"
            @resume="attack.resume()"
            @stop="attack.stop()"
            @clear="store.clearResults()"
            @open-settings="sideTab = 'settings'"
          />
          <IntruderResultsTable
            :results="store.results.value"
            :extract-names="extractNames"
            :match-names="matchNames"
            :show-payload-hits="settings.grepPayloads.value.enabled"
            :selected-index="selectedRow?.index ?? null"
            @select="selectedRow = $event"
          />
          <IntruderResultDetail v-if="selectedRow" :row="selectedRow" class="detail-panel" />
        </div>
      </template>

      <template #side>
        <IntruderSideTabs v-model="sideTab">
          <template #payloads>
            <IntruderPayloadsPanel
              :sets="state.payloadSets.value"
              :set-count="state.setCount.value"
              :position-count="state.positions.value.length"
              :attack-type="state.attackType.value"
              :position-labels="positionLabels"
              :running="store.running.value"
              @update:sets="state.payloadSets.value = $event"
            />
          </template>
          <template #resourcePool>
            <IntruderResourcePoolPanel :running="store.running.value" />
          </template>
          <template #settings>
            <IntruderSettingsPanel :running="store.running.value" />
          </template>
        </IntruderSideTabs>
      </template>
    </ResizableIntruderLayout>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RiCrosshairLine } from '@remixicon/vue'

import IntruderControlBar from '@/components/intruder/IntruderControlBar.vue'
import IntruderPayloadsPanel from '@/components/intruder/IntruderPayloadsPanel.vue'
import IntruderPositionsBar from '@/components/intruder/IntruderPositionsBar.vue'
import IntruderResourcePoolPanel from '@/components/intruder/IntruderResourcePoolPanel.vue'
import IntruderResultDetail from '@/components/intruder/IntruderResultDetail.vue'
import IntruderResultsTable from '@/components/intruder/IntruderResultsTable.vue'
import IntruderSettingsPanel from '@/components/intruder/IntruderSettingsPanel.vue'
import IntruderSideTabs, { type SideTabKey } from '@/components/intruder/IntruderSideTabs.vue'
import IntruderTemplateEditor from '@/components/intruder/IntruderTemplateEditor.vue'
import ResizableIntruderLayout from '@/components/layout/ResizableIntruderLayout.vue'
import type { IntruderResultRow } from '@/services/api'
import { intruderStore } from '@/stores/intruder'

import { useIntruderAttack } from './composables/useIntruderAttack'
import { useIntruderSettings } from './composables/useIntruderSettings'
import { useIntruderState } from './composables/useIntruderState'

const state = useIntruderState()
const settings = useIntruderSettings()
const attack = useIntruderAttack(state, settings)
const store = intruderStore

const editorRef = ref<InstanceType<typeof IntruderTemplateEditor>>()
const sideTab = ref<SideTabKey>('payloads')
const notice = ref('')
const selectedRow = ref<IntruderResultRow | null>(null)

const extractNames = computed(() =>
  settings.grep.value.extract.map((rule) => rule.name || '提取')
)
const matchNames = computed(() =>
  settings.grep.value.match.map((expression, index) => expression || `规则 ${index + 1}`)
)

const positionLabels = computed(() =>
  state.markers.value.map((marker) =>
    state.templateText.value.slice(marker.start, marker.end).replace(/§/g, '')
  )
)

let noticeTimer: ReturnType<typeof setTimeout> | undefined
function flashNotice(message: string) {
  notice.value = message
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, 4000)
}

function handleAddMark() {
  const selection = editorRef.value?.getSelection() ?? null
  if (!state.addMark(selection)) {
    flashNotice('请先选中模板中某一段文本（不能跨字段、不能为空选区）')
  }
}

async function handleStart() {
  const error = await attack.start()
  if (error) flashNotice(error)
}

onMounted(() => {
  if (!state.positions.value.length) {
    flashNotice('提示：在模板中选中一段文本后点「Add §」标记攻击位置，或点「Auto §」自动标记')
  }
})

watch(
  () => store.results.value.length,
  () => {
    // 选中行被窗口截断移除时同步清空详情
    if (selectedRow.value && !store.results.value.some((row) => row.index === selectedRow.value?.index)) {
      selectedRow.value = null
    }
  }
)
</script>

<style scoped>
.intruder-module {
  @apply h-full w-full;
}

.pane {
  @apply flex flex-col h-full min-h-0 bg-white;
}

.pane-header {
  @apply flex items-center justify-between px-2 py-1.5 border-b border-gray-200 bg-gray-50;
}

.pane-title {
  @apply flex items-center text-xs font-semibold text-gray-700;
}

.notice-bar {
  @apply px-2 py-1 text-xs text-amber-700 bg-amber-50 border-t border-amber-200;
}

.results-pane {
  @apply bg-gray-50;
}

.detail-panel {
  @apply shrink-0;
  height: 38%;
}
</style>
