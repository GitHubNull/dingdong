<template>
  <div class="proxy-settings">
    <div class="settings-section">
      <h4 class="section-title">{{ t('settings.proxyPage.title') }}</h4>
      
      <div class="form-grid">
        <div class="form-item">
          <label class="form-label">{{ t('settings.proxyPage.port') }}</label>
          <input 
            v-model.number="localSettings.port" 
            type="number" 
            class="form-input"
            min="1024"
            max="65535"
            @change="emitChange"
          />
          <p class="form-help">{{ t('settings.proxyPage.portHelp') }}</p>
        </div>
        
        <div class="form-item">
          <label class="form-label">
            <input 
              v-model="localSettings.autoStart" 
              type="checkbox" 
              class="form-checkbox"
              @change="emitChange"
            />
            {{ t('settings.proxyPage.autostart') }}
          </label>
          <p class="form-help">{{ t('settings.proxyPage.autostartHelp') }}</p>
        </div>
        
        <div class="form-item">
          <label class="form-label">
            <input 
              v-model="localSettings.enableHttps" 
              type="checkbox" 
              class="form-checkbox"
              @change="emitChange"
            />
            {{ t('settings.proxyPage.https') }}
          </label>
          <p class="form-help">{{ t('settings.proxyPage.httpsHelp') }}</p>
        </div>
      </div>
    </div>

    <div class="settings-section">
      <h4 class="section-title">{{ t('settings.proxyPage.perfTitle') }}</h4>
      
      <div class="form-grid">
        <div class="form-item">
          <label class="form-label">{{ t('settings.proxyPage.maxConn') }}</label>
          <input 
            v-model.number="localSettings.maxConnections" 
            type="number" 
            class="form-input"
            min="100"
            max="10000"
            @change="emitChange"
          />
          <p class="form-help">{{ t('settings.proxyPage.maxConnHelp') }}</p>
        </div>
        
        <div class="form-item">
          <label class="form-label">{{ t('settings.proxyPage.timeout') }}</label>
          <input 
            v-model.number="localSettings.timeout" 
            type="number" 
            class="form-input"
            min="5000"
            max="300000"
            @change="emitChange"
          />
          <p class="form-help">{{ t('settings.proxyPage.timeoutHelp') }}</p>
        </div>
        
        <div class="form-item">
          <label class="form-label">{{ t('settings.proxyPage.logLevel') }}</label>
          <select v-model="localSettings.logLevel" class="form-input" @change="emitChange">
            <option value="debug">{{ t('settings.proxyPage.levelDebug') }}</option>
            <option value="info">{{ t('settings.proxyPage.levelInfo') }}</option>
            <option value="warn">{{ t('settings.proxyPage.levelWarn') }}</option>
            <option value="error">{{ t('settings.proxyPage.levelError') }}</option>
          </select>
          <p class="form-help">{{ t('settings.proxyPage.logLevelHelp') }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, watch } from 'vue'

interface ProxySettings {
  port: number
  autoStart: boolean
  enableHttps: boolean
  logLevel: string
  maxConnections: number
  timeout: number
}

interface Props {
  modelValue: ProxySettings
}

interface Emits {
  (e: 'update:modelValue', value: ProxySettings): void
  (e: 'change', key: string, value: any): void
}

const { t } = useI18n()

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const localSettings = ref<ProxySettings>({ ...props.modelValue })

// 内容相等即跳过，防止与下方 watcher 形成无限回声：
// 外部赋值 → 本地替换 → emit 新对象 → 外部再赋值 → …（WebKit 下会把 web 进程跑死）
const isSameSettings = (a: ProxySettings, b: ProxySettings): boolean => {
  return JSON.stringify(a) === JSON.stringify(b)
}

// 监听外部变化
watch(() => props.modelValue, (newValue) => {
  if (!isSameSettings(newValue, localSettings.value)) {
    localSettings.value = { ...newValue }
  }
}, { deep: true })

// 监听本地变化，同步到外部
watch(localSettings, (newValue) => {
  if (!isSameSettings(newValue, props.modelValue)) {
    emit('update:modelValue', { ...newValue })
  }
}, { deep: true })

const emitChange = () => {
  emit('change', 'proxy', localSettings.value)
}
</script>

<style scoped>
.proxy-settings {
  @apply space-y-6;
}

.settings-section {
  @apply bg-white border border-gray-200 rounded-lg p-6;
}

.section-title {
  @apply text-lg font-semibold text-gray-800 mb-4 pb-2 border-b border-gray-100;
}

.form-grid {
  @apply grid grid-cols-1 gap-4;
}

.form-item {
  @apply space-y-2;
}

.form-label {
  @apply block text-sm font-medium text-gray-700 flex items-center gap-2;
}

.form-input {
  @apply w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm 
         focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500;
}

.form-checkbox {
  @apply h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded;
}

.form-help {
  @apply text-xs text-gray-500;
}
</style>