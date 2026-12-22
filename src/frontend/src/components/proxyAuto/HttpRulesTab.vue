<template>
  <div class="http-rules-tab">
    <div class="section-header">
      <div class="section-heading">
        <h4>{{ t('proxyAuto.http.sectionTitle') }}</h4>
        <p>{{ t('proxyAuto.http.sectionHint') }}</p>
      </div>
      <div class="only-scope">
        <GSwitch
          :model-value="httpOnlyInScope"
          @update:model-value="emit('update:onlyInScope', $event)"
        >
          {{ t('proxyAuto.http.onlyInScope') }}
        </GSwitch>
        <span class="only-scope-hint">{{ t('proxyAuto.http.onlyInScopeHint') }}</span>
      </div>
    </div>

    <HttpRuleTable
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

    <HttpRuleEditorModal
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
import HttpRuleTable from './HttpRuleTable.vue'
import HttpRuleEditorModal from './HttpRuleEditorModal.vue'
import type { ProxyAutoHttpRule } from '@/services/api'
import { newHttpRule } from './proxyAutoFormats'

const props = defineProps<{
  rules: ProxyAutoHttpRule[]
  selectedId: string
  httpOnlyInScope: boolean
}>()

const emit = defineEmits<{
  'update:rules': [value: ProxyAutoHttpRule[]]
  'update:selectedId': [value: string]
  'update:onlyInScope': [value: boolean]
  import: []
}>()

const { t } = useI18n()

const editorOpen = ref(false)
const editingRule = ref<ProxyAutoHttpRule | null>(null)
const editingExisting = ref(false)

const openAdd = () => {
  editingRule.value = newHttpRule()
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

const saveEditing = (rule: ProxyAutoHttpRule) => {
  const list = [...props.rules]
  const index = list.findIndex(item => item.id === rule.id)
  if (index >= 0) {
    list.splice(index, 1, rule)
  } else {
    const id = rule.id || crypto.randomUUID()
    const next = { ...rule, id }
    list.push(next)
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
