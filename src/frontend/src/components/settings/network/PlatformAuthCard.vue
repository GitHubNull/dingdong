<template>
  <section class="card">
    <header class="card-title">{{ t('settings.network.conn.platformAuth.title') }}</header>
    <p class="card-hint">{{ t('settings.network.conn.platformAuth.hint') }}</p>
    <div class="row">
      <GCheckbox v-model="auth.enabled" :label="t('settings.network.conn.platformAuth.enable')" />
    </div>
    <div class="toolbar">
      <button class="action-btn-sm" :disabled="!auth.enabled" @click="addRule">
        {{ t('settings.network.common.add') }}
      </button>
      <button class="action-btn-sm" :disabled="!auth.enabled || selectedIndex < 0" @click="editSelected">
        {{ t('settings.network.common.edit') }}
      </button>
      <button class="action-btn-sm" :disabled="!auth.enabled || selectedIndex < 0" @click="removeSelected">
        {{ t('settings.network.common.remove') }}
      </button>
    </div>
    <div class="table-wrap">
      <table class="rule-table">
        <thead>
          <tr>
            <th class="check-cell">{{ t('settings.network.common.enabled') }}</th>
            <th>{{ t('settings.network.conn.platformAuth.host') }}</th>
            <th>{{ t('settings.network.conn.platformAuth.type') }}</th>
            <th>{{ t('settings.network.conn.platformAuth.username') }}</th>
            <th>{{ t('settings.network.conn.platformAuth.domain') }}</th>
            <th>{{ t('settings.network.conn.platformAuth.domainHostname') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="auth.rules.length === 0">
            <td class="empty-cell" colspan="6">
              <GEmpty size="small" :description="t('settings.network.conn.platformAuth.empty')">
                <template #actions>
                  <GEmptyAction
                    v-if="auth.enabled"
                    :icon="DdPlus"
                    :label="t('settings.network.common.add')"
                    @click="addRule"
                  />
                </template>
              </GEmpty>
            </td>
          </tr>
          <tr
            v-for="(rule, index) in auth.rules"
            :key="index"
            :class="{ 'bg-blue-50': index === selectedIndex }"
            @click="selectedIndex = index"
          >
            <td class="check-cell"><GCheckbox v-model="rule.enabled" /></td>
            <td>{{ rule.destinationHost }}</td>
            <td>{{ authTypeLabel(rule.authType, t) }}</td>
            <td>{{ rule.username }}</td>
            <td>{{ rule.domain }}</td>
            <td>{{ rule.domainHostname }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="row mt-2">
      <GCheckbox
        v-model="auth.promptOnFailure"
        :label="t('settings.network.conn.platformAuth.promptOnFailure')"
      />
    </div>

    <EditPlatformAuthModal v-model:visible="modalVisible" :initial="editingRule" @confirm="confirmEdit" />
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import { toast } from '@/composables/useToast'
import { authTypeLabel } from './authLabels'
import type { ConnectionsSection, PlatformAuthRule } from '@/services/api/networkTypes'
import { validateHostPattern } from './networkRules'
import { injectNetworkSection } from './networkContext'
import EditPlatformAuthModal from './EditPlatformAuthModal.vue'

const { t } = useI18n()
const section = injectNetworkSection<ConnectionsSection>()
const auth = section.platformAuth

const selectedIndex = ref(-1)
const modalVisible = ref(false)
let editingIndex = -1
const editingRule = ref<PlatformAuthRule>(createEmptyRule())

function createEmptyRule(): PlatformAuthRule {
  return {
    enabled: true,
    destinationHost: '',
    authType: 'basic',
    username: '',
    password: '',
    domain: '',
    domainHostname: ''
  }
}

function addRule(): void {
  editingIndex = -1
  editingRule.value = createEmptyRule()
  modalVisible.value = true
}

function editSelected(): void {
  const rules = auth.rules
  if (selectedIndex.value < 0 || selectedIndex.value >= rules.length) return
  editingIndex = selectedIndex.value
  editingRule.value = JSON.parse(JSON.stringify(rules[editingIndex])) as PlatformAuthRule
  modalVisible.value = true
}

function confirmEdit(rule: PlatformAuthRule): void {
  const error = validateHostPattern(rule.destinationHost)
  if (error) {
    toast.warning(t('settings.network.common.invalidHost', { message: error }))
    return
  }
  if (rule.destinationHost.trim() === '*') {
    toast.warning(t('settings.network.conn.platformAuthModal.hostWildcardAll'))
    return
  }
  if (!rule.username.trim()) {
    toast.warning(t('settings.network.common.usernameRequired'))
    return
  }
  if (editingIndex >= 0) {
    auth.rules[editingIndex] = rule
  } else {
    auth.rules.push(rule)
  }
  modalVisible.value = false
}

function removeSelected(): void {
  if (selectedIndex.value < 0) return
  auth.rules.splice(selectedIndex.value, 1)
  selectedIndex.value = -1
}
</script>

<style scoped src="./networkCards.css"></style>
