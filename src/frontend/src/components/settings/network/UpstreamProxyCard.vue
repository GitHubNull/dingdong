<template>
  <section class="card">
    <header class="card-title">上游代理服务器</header>
    <p class="card-hint">
      控制出站请求发往上游代理服务器还是直接发往目标服务器；首条命中的规则生效。要把全部流量走同一代理，请添加目标主机为 * 的规则。
    </p>
    <div class="toolbar">
      <button class="action-btn-sm" @click="addRule">添加</button>
      <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="editSelected">编辑</button>
      <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="removeSelected">
        删除
      </button>
      <button class="action-btn-sm" :disabled="selectedIndex <= 0" @click="move(-1)">上移</button>
      <button
        class="action-btn-sm"
        :disabled="selectedIndex < 0 || selectedIndex >= section.upstreamProxies.length - 1"
        @click="move(1)"
      >
        下移
      </button>
    </div>
    <div class="table-wrap">
      <table class="rule-table">
        <thead>
          <tr>
            <th class="check-cell">启用</th>
            <th>目标主机</th>
            <th>代理主机</th>
            <th>代理端口</th>
            <th>认证类型</th>
            <th>用户名</th>
            <th>描述</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="section.upstreamProxies.length === 0">
            <td class="empty-cell" colspan="7">尚未配置上游代理（全部直连）</td>
          </tr>
          <tr
            v-for="(rule, index) in section.upstreamProxies"
            :key="index"
            :class="{ 'bg-blue-50': index === selectedIndex }"
            @click="selectedIndex = index"
          >
            <td class="check-cell"><GCheckbox v-model="rule.enabled" /></td>
            <td>{{ rule.destinationHost }}</td>
            <td>{{ rule.proxyHost || '（直连）' }}</td>
            <td>{{ rule.proxyHost ? rule.proxyPort : '' }}</td>
            <td>{{ proxyAuthTypeLabel(rule.authType) }}</td>
            <td>{{ rule.username }}</td>
            <td>{{ rule.description }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <EditUpstreamRuleModal v-model:visible="modalVisible" :initial="editingRule" @confirm="confirmEdit" />
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import { toast } from '@/composables/useToast'
import { proxyAuthTypeLabel } from './authLabels'
import type { ConnectionsSection, UpstreamProxyRule } from '@/services/api/networkTypes'
import { validateUpstreamRule, moveItem } from './networkRules'
import { injectNetworkSection } from './networkContext'
import EditUpstreamRuleModal from './EditUpstreamRuleModal.vue'

const section = injectNetworkSection<ConnectionsSection>()

const selectedIndex = ref(-1)
const modalVisible = ref(false)
let editingIndex = -1
const editingRule = ref<UpstreamProxyRule>(createEmptyRule())

function createEmptyRule(): UpstreamProxyRule {
  return {
    enabled: true,
    destinationHost: '*',
    proxyHost: '',
    proxyPort: 0,
    authType: 'none',
    username: '',
    password: '',
    domain: '',
    domainHostname: '',
    spnegoEncoding: 'der',
    negotiateAuthScheme: 'negotiate',
    description: ''
  }
}

function addRule(): void {
  editingIndex = -1
  editingRule.value = createEmptyRule()
  modalVisible.value = true
}

function editSelected(): void {
  const rules = section.upstreamProxies
  if (selectedIndex.value < 0 || selectedIndex.value >= rules.length) return
  editingIndex = selectedIndex.value
  editingRule.value = JSON.parse(JSON.stringify(rules[editingIndex])) as UpstreamProxyRule
  modalVisible.value = true
}

function confirmEdit(rule: UpstreamProxyRule): void {
  const error = validateUpstreamRule(rule)
  if (error) {
    toast.warning(error)
    return
  }
  const rules = section.upstreamProxies
  if (editingIndex >= 0) {
    rules[editingIndex] = rule
  } else {
    rules.push(rule)
  }
  modalVisible.value = false
}

function removeSelected(): void {
  if (selectedIndex.value < 0) return
  section.upstreamProxies.splice(selectedIndex.value, 1)
  selectedIndex.value = -1
}

function move(delta: number): void {
  const rules = section.upstreamProxies
  const index = selectedIndex.value
  const target = index + delta
  if (index < 0 || index >= rules.length || target < 0 || target >= rules.length) return
  moveItem(rules, index, delta)
  selectedIndex.value = target
}
</script>

<style scoped src="./networkCards.css"></style>
