<template>
  <section class="card">
    <header class="card-title">流式响应</header>
    <p class="card-hint">
      指定哪些 URL 返回「流式」响应（不终止的响应）。代理会边接收边直通给客户端；重放器实时更新响应面板；入侵器等其他工具遇到流式响应直接关闭连接。
    </p>
    <div class="row">
      <GCheckbox
        v-model="streaming.useAdvancedScopeControl"
        label="使用高级 Scope 控制（按目标域含入规则判定）"
      />
    </div>
    <template v-if="!streaming.useAdvancedScopeControl">
      <div class="toolbar">
        <button class="action-btn-sm" @click="addRule">添加</button>
        <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="editSelected">
          编辑
        </button>
        <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="removeSelected">
          删除
        </button>
        <button class="action-btn-sm" @click="pasteUrl">粘贴 URL</button>
        <button class="action-btn-sm" @click="loadFromFile">从文件加载…</button>
      </div>
      <div class="table-wrap">
        <table class="rule-table">
          <thead>
            <tr>
              <th class="check-cell">启用</th>
              <th>URL 前缀</th>
              <th class="check-cell">包含子域</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="streaming.rules.length === 0">
              <td class="empty-cell" colspan="3">尚未配置流式响应 URL</td>
            </tr>
            <tr
              v-for="(rule, index) in streaming.rules"
              :key="index"
              :class="{ 'bg-blue-50': index === selectedIndex }"
              @click="selectedIndex = index"
            >
              <td class="check-cell"><GCheckbox v-model="rule.enabled" /></td>
              <td>{{ rule.prefix }}</td>
              <td class="check-cell"><GCheckbox v-model="rule.includeSubdomains" /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <div class="flex flex-col gap-1.5 mt-2">
      <GCheckbox
        v-model="streaming.storeResponses"
        label="存储流式响应（可能产生大体积临时数据）"
      />
      <GCheckbox v-model="streaming.stripChunkedMetadata" label="存储时剥离分块编码元数据" />
    </div>

    <EditStreamingRuleModal
      v-model:visible="modalVisible"
      :initial="editingRule"
      @confirm="confirmEdit"
    />
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { HttpSection, StreamingRule } from '@/services/api/networkTypes'
import { validateUrlPrefix } from './networkRules'
import { injectNetworkSection } from './networkContext'
import EditStreamingRuleModal from './EditStreamingRuleModal.vue'

const section = injectNetworkSection<HttpSection>()
const streaming = section.streaming

const selectedIndex = ref(-1)
const modalVisible = ref(false)
let editingIndex = -1
const editingRule = ref<StreamingRule>(createEmptyRule())

function createEmptyRule(): StreamingRule {
  return { enabled: true, prefix: '', includeSubdomains: false }
}

function addRule(): void {
  editingIndex = -1
  editingRule.value = createEmptyRule()
  modalVisible.value = true
}

function editSelected(): void {
  const rules = streaming.rules
  if (selectedIndex.value < 0 || selectedIndex.value >= rules.length) return
  editingIndex = selectedIndex.value
  editingRule.value = JSON.parse(JSON.stringify(rules[editingIndex])) as StreamingRule
  modalVisible.value = true
}

function confirmEdit(rule: StreamingRule): void {
  const error = validateUrlPrefix(rule.prefix)
  if (error) {
    toast.warning(error)
    return
  }
  rule.prefix = rule.prefix.trim()
  const rules = streaming.rules
  if (editingIndex >= 0) {
    rules[editingIndex] = rule
  } else {
    rules.push(rule)
  }
  modalVisible.value = false
}

function removeSelected(): void {
  if (selectedIndex.value < 0) return
  streaming.rules.splice(selectedIndex.value, 1)
  selectedIndex.value = -1
}

async function pasteUrl(): Promise<void> {
  try {
    const text = (await ipcApiService.readClipboardText()).trim()
    if (!text) {
      toast.warning('剪贴板为空')
      return
    }
    const error = validateUrlPrefix(text)
    if (error) {
      toast.warning(error)
      return
    }
    streaming.rules.push({ enabled: true, prefix: text, includeSubdomains: false })
    toast.success('已从剪贴板添加 URL 前缀')
  } catch (error) {
    toast.error(`读取剪贴板失败：${error instanceof Error ? error.message : String(error)}`)
  }
}

async function loadFromFile(): Promise<void> {
  try {
    const path = await ipcApiService.openFileDialog([{ name: 'URL 列表', extensions: ['txt'] }])
    if (!path) return
    const text = await ipcApiService.readTextFile(path)
    const lines = text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
    const invalid = lines.find((line) => validateUrlPrefix(line) !== null)
    if (invalid) {
      toast.warning(`文件中存在无效 URL 前缀：${invalid}`)
      return
    }
    for (const line of lines) {
      streaming.rules.push({ enabled: true, prefix: line, includeSubdomains: false })
    }
    toast.success(`已从文件添加 ${lines.length} 条 URL 前缀`)
  } catch (error) {
    toast.error(`加载文件失败：${error instanceof Error ? error.message : String(error)}`)
  }
}
</script>

<style scoped src="./networkCards.css"></style>
