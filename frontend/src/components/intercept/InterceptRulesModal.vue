<template>
  <div v-if="visible" class="modal-overlay" @click="closeModal">
    <div class="modal-container" @click.stop>
      <div class="modal-header">
        <h3 class="modal-title">
          <RiFilterLine size="18" class="mr-2" />
          拦截规则配置
        </h3>
        <button class="close-btn" @click="closeModal">
          <RiCloseLine size="20" />
        </button>
      </div>
      
      <div class="modal-body">
        <!-- 规则列表 -->
        <div class="rules-section">
          <div class="section-header">
            <h4 class="section-title">拦截规则列表</h4>
            <button class="add-btn" @click="addNewRule">
              <RiAddLine size="16" class="mr-1" />
              添加规则
            </button>
          </div>
          
          <div class="rules-list">
            <div v-if="rules.length === 0" class="empty-state">
              <RiInboxLine size="48" class="text-gray-400 mb-2" />
              <p class="text-gray-500 text-sm">暂无拦截规则</p>
              <p class="text-gray-400 text-xs">未配置规则时将拦截所有请求</p>
            </div>
            
            <div
              v-for="(rule, index) in rules"
              :key="rule.id"
              class="rule-item"
              :class="{ disabled: !rule.enabled }"
            >
              <div class="rule-content">
                <!-- 启用/禁用开关 -->
                <div class="rule-toggle">
                  <GSwitch
                    v-model="rule.enabled"
                    @change="updateRule(index)"
                    size="small"
                  />
                </div>
                
                <!-- 规则配置 -->
                <div class="rule-config">
                  <div class="config-row">
                    <label class="config-label">URL模式:</label>
                    <input
                      v-model="rule.pattern"
                      type="text"
                      class="config-input"
                      placeholder="例如: *.example.com/api/* 或 正则表达式"
                      @blur="updateRule(index)"
                    />
                  </div>
                  
                  <div class="config-row">
                    <label class="config-label">请求方法:</label>
                    <select v-model="rule.method" class="config-select" @change="updateRule(index)">
                      <option value="">所有方法</option>
                      <option value="GET">GET</option>
                      <option value="POST">POST</option>
                      <option value="PUT">PUT</option>
                      <option value="DELETE">DELETE</option>
                      <option value="PATCH">PATCH</option>
                      <option value="HEAD">HEAD</option>
                      <option value="OPTIONS">OPTIONS</option>
                    </select>
                  </div>
                  
                  <div class="config-row">
                    <label class="config-label">内容类型:</label>
                    <input
                      v-model="rule.contentType"
                      type="text"
                      class="config-input"
                      placeholder="例如: application/json (可选)"
                      @blur="updateRule(index)"
                    />
                  </div>
                  
                  <div class="config-row">
                    <label class="config-label">规则类型:</label>
                    <select v-model="rule.matchType" class="config-select" @change="updateRule(index)">
                      <option value="wildcard">通配符匹配</option>
                      <option value="regex">正则表达式</option>
                      <option value="exact">精确匹配</option>
                    </select>
                  </div>

                  <div class="config-row">
                    <label class="config-label">帧类型:</label>
                    <select v-model="rule.frameType" class="config-select" @change="updateRule(index)">
                      <option value="">任意（HTTP 与 WS）</option>
                      <option value="text">WS 文本帧</option>
                      <option value="binary">WS 二进制帧</option>
                    </select>
                  </div>

                  <div class="config-row">
                    <label class="config-label">WS 方向:</label>
                    <select v-model="rule.direction" class="config-select" @change="updateRule(index)">
                      <option value="">任意方向</option>
                      <option value="c2s">发送（客户端→服务端）</option>
                      <option value="s2c">接收（服务端→客户端）</option>
                    </select>
                  </div>
                </div>
                
                <!-- 操作按钮 -->
                <div class="rule-actions">
                  <button class="action-btn test-btn" @click="testRule(rule)" title="测试规则">
                    <RiPlayLine size="14" />
                  </button>
                  <button class="action-btn delete-btn" @click="deleteRule(index)" title="删除规则">
                    <RiDeleteBinLine size="14" />
                  </button>
                </div>
              </div>
              
              <!-- 规则描述 -->
              <div class="rule-description">
                <span class="desc-text">{{ getRuleDescription(rule) }}</span>
                <span v-if="rule.lastMatch" class="last-match">
                  最后匹配: {{ formatTime(rule.lastMatch) }}
                </span>
              </div>
            </div>
          </div>
        </div>
        
        <!-- 全局设置 -->
        <div class="global-settings">
          <h4 class="section-title">全局设置</h4>
          <p class="ws-note">
            WebSocket 控制帧（Ping/Pong/Close）始终直通，不参与拦截；仅文本/二进制数据帧可被拦截。
          </p>
          
          <div class="setting-item">
            <label class="setting-label">
              <GSwitch
                v-model="globalSettings.interceptEnabled"
                @change="updateGlobalSettings"
              />
              启用拦截功能
            </label>
            <span class="setting-description">
              关闭后将停止所有请求拦截
            </span>
          </div>
          
          <div class="setting-item">
            <label class="setting-label">
              <GSwitch
                v-model="globalSettings.autoForward"
                @change="updateGlobalSettings"
              />
              自动转发未匹配请求
            </label>
            <span class="setting-description">
              不匹配任何规则的请求将自动转发
            </span>
          </div>
          
          <div class="setting-item">
            <label class="setting-label">队列大小限制:</label>
            <input
              v-model.number="globalSettings.maxQueueSize"
              type="number"
              class="setting-input"
              min="1"
              max="1000"
              @blur="updateGlobalSettings"
            />
            <span class="setting-description">最大拦截队列大小</span>
          </div>
        </div>
      </div>
      
      <div class="modal-footer">
        <button class="footer-btn cancel-btn" @click="closeModal">
          取消
        </button>
        <button class="footer-btn save-btn" @click="saveAndClose">
          <RiSaveLine size="16" class="mr-1" />
          保存配置
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, watch } from 'vue'
import GSwitch from '../ui/basic/GSwitch.vue'
import { 
  RiFilterLine, 
  RiCloseLine, 
  RiAddLine, 
  RiInboxLine,
  RiPlayLine,
  RiDeleteBinLine,
  RiSaveLine
} from '@remixicon/vue'

// 拦截规则接口
interface InterceptRule {
  id: string
  pattern: string
  method: string
  contentType: string
  matchType: 'wildcard' | 'regex' | 'exact'
  enabled: boolean
  lastMatch?: Date
  /** WS 帧类型筛选：text / binary，空 = 任意 */
  frameType?: string
  /** WS 方向筛选：c2s / s2c，空 = 任意 */
  direction?: string
}

// 全局设置接口
interface GlobalSettings {
  interceptEnabled: boolean
  autoForward: boolean
  maxQueueSize: number
}

// Props
const props = defineProps<{
  visible: boolean
  initialRules?: InterceptRule[]
  initialSettings?: GlobalSettings
}>()

// Emits
const emit = defineEmits<{
  close: []
  save: [rules: InterceptRule[], settings: GlobalSettings]
  rulesChanged: [rules: InterceptRule[]]
}>()

// 响应式数据
const rules = ref<InterceptRule[]>([])
const globalSettings = reactive<GlobalSettings>({
  interceptEnabled: true,
  autoForward: false,
  maxQueueSize: 100
})

// 监听props变化
watch(() => props.visible, (visible) => {
  if (visible) {
    // 初始化数据
    rules.value = props.initialRules ? [...props.initialRules] : []
    Object.assign(globalSettings, props.initialSettings || {
      interceptEnabled: true,
      autoForward: false,
      maxQueueSize: 100
    })
  }
})

// 方法
const closeModal = () => {
  emit('close')
}

const addNewRule = () => {
  const newRule: InterceptRule = {
    id: `rule_${Date.now()}`,
    pattern: '',
    method: '',
    contentType: '',
    matchType: 'wildcard',
    enabled: true,
    frameType: '',
    direction: ''
  }
  rules.value.push(newRule)
}

const deleteRule = (index: number) => {
  rules.value.splice(index, 1)
  emit('rulesChanged', [...rules.value])
}

const updateRule = (_index: number) => {
  // 触发规则更新事件
  emit('rulesChanged', [...rules.value])
}

const updateGlobalSettings = () => {
  // 全局设置更新逻辑
  console.log('Global settings updated:', globalSettings)
}

const testRule = (rule: InterceptRule) => {
  // 测试规则逻辑
  console.log('Testing rule:', rule)
  // 这里可以添加规则测试逻辑
}

const getRuleDescription = (rule: InterceptRule): string => {
  if (!rule.pattern) return '未配置规则'
  
  let desc = `${rule.matchType === 'wildcard' ? '通配符' : rule.matchType === 'regex' ? '正则' : '精确'}匹配: ${rule.pattern}`
  
  if (rule.method) {
    desc += ` | 方法: ${rule.method}`
  }
  
  if (rule.contentType) {
    desc += ` | 类型: ${rule.contentType}`
  }

  if (rule.frameType) {
    desc += ` | WS帧: ${rule.frameType === 'binary' ? '二进制' : '文本'}`
  }

  if (rule.direction) {
    desc += ` | 方向: ${rule.direction === 'c2s' ? '发送' : '接收'}`
  }

  return desc
}

const formatTime = (date: Date): string => {
  return date.toLocaleTimeString()
}

const saveAndClose = () => {
  emit('save', [...rules.value], { ...globalSettings })
  closeModal()
}
</script>

<style scoped src="./InterceptRulesModal.styles.css"></style>