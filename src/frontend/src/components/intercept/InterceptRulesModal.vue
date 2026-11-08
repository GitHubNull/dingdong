<template>
  <div v-if="visible" class="modal-overlay" @click="closeModal">
    <div class="modal-container" @click.stop>
      <div class="modal-header">
        <h3 class="modal-title">
          <RiFilterLine size="18" class="mr-2" />
          {{ t('proxy.intercept.rules.title') }}
        </h3>
        <button class="close-btn" @click="closeModal">
          <RiCloseLine size="20" />
        </button>
      </div>
      
      <div class="modal-body">
        <!-- 规则列表 -->
        <div class="rules-section">
          <div class="section-header">
            <h4 class="section-title">{{ t('proxy.intercept.rules.listTitle') }}</h4>
            <button class="add-btn" @click="addNewRule">
              <RiAddLine size="16" class="mr-1" />
              {{ t('proxy.intercept.rules.addRule') }}
            </button>
          </div>
          
          <div class="rules-list">
            <div v-if="rules.length === 0" class="empty-state">
              <RiInboxLine size="48" class="text-gray-400 mb-2" />
              <p class="text-gray-500 text-sm">{{ t('proxy.intercept.rules.empty') }}</p>
              <p class="text-gray-400 text-xs">{{ t('proxy.intercept.rules.emptyHint') }}</p>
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
                    <label class="config-label">{{ t('proxy.intercept.rules.urlPattern') }}</label>
                    <input
                      v-model="rule.pattern"
                      type="text"
                      class="config-input"
                      :placeholder="t('proxy.intercept.rules.urlPlaceholder')"
                      @blur="updateRule(index)"
                    />
                  </div>
                  
                  <div class="config-row">
                    <label class="config-label">{{ t('proxy.intercept.rules.method') }}</label>
                    <select v-model="rule.method" class="config-select" @change="updateRule(index)">
                      <option value="">{{ t('proxy.intercept.rules.allMethods') }}</option>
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
                    <label class="config-label">{{ t('proxy.intercept.rules.contentType') }}</label>
                    <input
                      v-model="rule.contentType"
                      type="text"
                      class="config-input"
                      :placeholder="t('proxy.intercept.rules.ctPlaceholder')"
                      @blur="updateRule(index)"
                    />
                  </div>
                  
                  <div class="config-row">
                    <label class="config-label">{{ t('proxy.intercept.rules.matchType') }}</label>
                    <select v-model="rule.matchType" class="config-select" @change="updateRule(index)">
                      <option value="wildcard">{{ t('proxy.intercept.rules.wildcard') }}</option>
                      <option value="regex">{{ t('proxy.intercept.rules.regexOpt') }}</option>
                      <option value="exact">{{ t('proxy.intercept.rules.exact') }}</option>
                    </select>
                  </div>

                  <div class="config-row">
                    <label class="config-label">{{ t('proxy.intercept.rules.frameType') }}</label>
                    <select v-model="rule.frameType" class="config-select" @change="updateRule(index)">
                      <option value="">{{ t('proxy.intercept.rules.frameAny') }}</option>
                      <option value="text">{{ t('proxy.intercept.rules.frameText') }}</option>
                      <option value="binary">{{ t('proxy.intercept.rules.frameBinary') }}</option>
                    </select>
                  </div>

                  <div class="config-row">
                    <label class="config-label">{{ t('proxy.intercept.rules.direction') }}</label>
                    <select v-model="rule.direction" class="config-select" @change="updateRule(index)">
                      <option value="">{{ t('proxy.intercept.rules.dirAny') }}</option>
                      <option value="c2s">{{ t('proxy.intercept.rules.dirC2s') }}</option>
                      <option value="s2c">{{ t('proxy.intercept.rules.dirS2c') }}</option>
                    </select>
                  </div>
                </div>
                
                <!-- 操作按钮 -->
                <div class="rule-actions">
                  <button class="action-btn test-btn" @click="testRule(rule)" :title="t('proxy.intercept.rules.testRule')">
                    <RiPlayLine size="14" />
                  </button>
                  <button class="action-btn delete-btn" @click="deleteRule(index)" :title="t('proxy.intercept.rules.deleteRule')">
                    <RiDeleteBinLine size="14" />
                  </button>
                </div>
              </div>
              
              <!-- 规则描述 -->
              <div class="rule-description">
                <span class="desc-text">{{ getRuleDescription(rule) }}</span>
                <span v-if="rule.lastMatch" class="last-match">
                  {{ t('proxy.intercept.rules.lastMatch', { time: formatTime(rule.lastMatch) }) }}
                </span>
              </div>
            </div>
          </div>
        </div>
        
        <!-- 全局设置 -->
        <div class="global-settings">
          <h4 class="section-title">{{ t('proxy.intercept.rules.globalTitle') }}</h4>
          <p class="ws-note">
            {{ t('proxy.intercept.rules.wsNote') }}
          </p>
          
          <div class="setting-item">
            <label class="setting-label">
              <GSwitch
                v-model="globalSettings.interceptEnabled"
                @change="updateGlobalSettings"
              />
              {{ t('proxy.intercept.rules.enable') }}
            </label>
            <span class="setting-description">
              {{ t('proxy.intercept.rules.enableHint') }}
            </span>
          </div>
          
          <div class="setting-item">
            <label class="setting-label">
              <GSwitch
                v-model="globalSettings.autoForward"
                @change="updateGlobalSettings"
              />
              {{ t('proxy.intercept.rules.autoForward') }}
            </label>
            <span class="setting-description">
              {{ t('proxy.intercept.rules.autoForwardHint') }}
            </span>
          </div>
          
          <div class="setting-item">
            <label class="setting-label">{{ t('proxy.intercept.rules.queueLimit') }}</label>
            <input
              v-model.number="globalSettings.maxQueueSize"
              type="number"
              class="setting-input"
              min="1"
              max="1000"
              @blur="updateGlobalSettings"
            />
            <span class="setting-description">{{ t('proxy.intercept.rules.queueDesc') }}</span>
          </div>
        </div>
      </div>
      
      <div class="modal-footer">
        <button class="footer-btn cancel-btn" @click="closeModal">
          {{ t('proxy.intercept.rules.cancel') }}
        </button>
        <button class="footer-btn save-btn" @click="saveAndClose">
          <RiSaveLine size="16" class="mr-1" />
          {{ t('proxy.intercept.rules.save') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, reactive, watch } from 'vue'

const { t } = useI18n()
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
  if (!rule.pattern) return t('proxy.intercept.rules.notConfigured')
  
  let desc = t('proxy.intercept.rules.matchLabel', { type: rule.matchType === 'wildcard' ? t('proxy.intercept.rules.mtWildcard') : rule.matchType === 'regex' ? t('proxy.intercept.rules.mtRegex') : t('proxy.intercept.rules.mtExact'), pattern: rule.pattern })
  
  if (rule.method) {
    desc += t('proxy.intercept.rules.methodPrefix', { m: rule.method })
  }
  
  if (rule.contentType) {
    desc += t('proxy.intercept.rules.ctPrefix', { t: rule.contentType })
  }

  if (rule.frameType) {
    desc += t('proxy.intercept.rules.wsPrefix', { f: rule.frameType === 'binary' ? t('proxy.intercept.rules.wsBinary') : t('proxy.intercept.rules.wsText') })
  }

  if (rule.direction) {
    desc += t('proxy.intercept.rules.dirPrefix', { d: rule.direction === 'c2s' ? t('proxy.intercept.rules.dirSend') : t('proxy.intercept.rules.dirRecv') })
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