<template>
  <div class="ws-rules-tab">
    <div class="section-header">
      <div class="section-heading">
        <h4>{{ t('proxyAuto.ws.sectionTitle') }}</h4>
        <p>{{ t('proxyAuto.ws.sectionHint') }}</p>
      </div>
      <div class="only-scope">
        <GSwitch
          :model-value="wsOnlyInScope"
          @update:model-value="emit('update:onlyInScope', $event)"
        >
          {{ t('proxyAuto.ws.onlyInScope') }}
        </GSwitch>
        <span class="only-scope-hint">{{ t('proxyAuto.ws.onlyInScopeHint') }}</span>
      </div>
    </div>

    <WsRuleTable
      :rules="rules"
      :selected-id="selectedId"
      @add="openAdd"
      @edit="openEdit"
      @remove="removeSelected"
      @select="emit('update:selectedId', $event)"
      @toggle="toggleRule"
      @up="moveSelected(-1)"
      @down="moveSelected(1)"
      @import="emit('import')"
    />

    <WsRuleEditorModal
      v-model="editorOpen"
      :rule="editingRule"
      :editing-existing="editingExisting"
      @save="saveEditing"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import WsRuleTable from './WsRuleTable.vue'
import WsRuleEditorModal from './WsRuleEditorModal.vue'
import type { ProxyAutoWsRule } from '@/services/api'
import { newWsRule } from './proxyAutoFormats'

const props = defineProps<{
  rules: ProxyAutoWsRule[]
  selectedId: string
  wsOnlyInScope: boolean
}>()

const emit = defineEmits<{
  'update:rules': [value: ProxyAutoWsRule[]]
  'update:selectedId': [value: string]
  'update:onlyInScope': [value: boolean]
  import: []
}>()

const { t } = useI18n()

const editorOpen = ref(false)
const editingRule = ref<ProxyAutoWsRule | null>(null)
const editingExisting = ref(false)

const openAdd = () => {
  editingRule.value = newWsRule()
  editingExisting.value = false
  editorOpen.value = true
}

const openEdit = () => {
  const selected = props.rules.find(rule => rule.id === props.selectedId)
  if (!selected) return
  editingRule.value = { ...selected }
  editingExisting.value = true
  editorOpen.value = true
}

const saveEditing = (rule: ProxyAutoWsRule) => {
  const list = [...props.rules]
  const index = list.findIndex(item => item.id === rule.id)
  if (index >= 0) {
    list.splice(index, 1, rule)
  } else {
    const id = rule.id || crypto.randomUUID()
    list.push({ ...rule, id })
    emit('update:selectedId', id)
  }
  emit('update:rules', list)
  editorOpen.value = false
}

const removeSelected = () => {
  if (!props.selectedId) return
  emit(
    'update:rules',
    props.rules.filter(rule => rule.id !== props.selectedId)
  )
  emit('update:selectedId', '')
}

const moveSelected = (delta: number) => {
  const list = [...props.rules]
  const index = list.findIndex(rule => rule.id === props.selectedId)
  const target = index + delta
  if (index < 0 || target < 0 || target >= list.length) return
  const [item] = list.splice(index, 1)
  list.splice(target, 0, item)
  emit('update:rules', list)
}

const toggleRule = (id: string, enabled: boolean) => {
  emit(
    'update:rules',
    props.rules.map(rule => (rule.id === id ? { ...rule, enabled } : rule))
  )
}
</script>

<style scoped src="./ProxyAutoRulesTab.styles.css"></style>
