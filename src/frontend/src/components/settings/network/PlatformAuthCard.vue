<template>
  <section class="card">
    <header class="card-title">平台认证</header>
    <p class="card-hint">
      对目标 Web 服务器的平台认证自动应答凭据；请求遇到 401/407 质询时按首条命中的规则重试。
    </p>
    <div class="row">
      <GCheckbox
        v-model="auth.enabled"
        label="启用平台认证（Do platform authentication）"
      />
    </div>
    <div class="toolbar">
      <button class="action-btn-sm" :disabled="!auth.enabled" @click="addRule">添加</button>
      <button
        class="action-btn-sm"
        :disabled="!auth.enabled || selectedIndex < 0"
        @click="editSelected"
      >
        编辑
      </button>
      <button
        class="action-btn-sm"
        :disabled="!auth.enabled || selectedIndex < 0"
        @click="removeSelected"
      >
        删除
      </button>
    </div>
    <div class="table-wrap">
      <table class="rule-table">
        <thead>
          <tr>
            <th class="check-cell">启用</th>
            <th>目标主机</th>
            <th>类型</th>
            <th>用户名</th>
            <th>域</th>
            <th>域主机名</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="auth.rules.length === 0">
            <td class="empty-cell" colspan="6">尚未配置平台认证规则</td>
          </tr>
          <tr
            v-for="(rule, index) in auth.rules"
            :key="index"
            :class="{ 'bg-blue-50': index === selectedIndex }"
            @click="selectedIndex = index"
          >
            <td class="check-cell"><GCheckbox v-model="rule.enabled" /></td>
            <td>{{ rule.destinationHost }}</td>
            <td>{{ authTypeLabel(rule.authType) }}</td>
            <td>{{ rule.username }}</td>
            <td>{{ rule.domain }}</td>
            <td>{{ rule.domainHostname }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="row mt-2">
      <GCheckbox v-model="auth.promptOnFailure" label="平台认证失败时提示输入凭据" />
    </div>

    <EditPlatformAuthModal v-model:visible="modalVisible" :initial="editingRule" @confirm="confirmEdit" />
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import { toast } from '@/composables/useToast'
import { authTypeLabel } from './authLabels'
import type { ConnectionsSection, PlatformAuthRule } from '@/services/api/networkTypes'
import { validateHostPattern } from './networkRules'
import { injectNetworkSection } from './networkContext'
import EditPlatformAuthModal from './EditPlatformAuthModal.vue'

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
    toast.warning(`目标主机无效：${error}`)
    return
  }
  if (rule.destinationHost.trim() === '*') {
    toast.warning('平台认证规则的目标主机不能为 *')
    return
  }
  if (!rule.username.trim()) {
    toast.warning('用户名不能为空')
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
