<!--
  内容面板 - 重构后的组件
  使用HttpMessageViewer等模块化组件替代原来的800行大文件
-->
<template>
  <div class="h-full flex flex-col bg-white rounded-lg overflow-hidden">
    <!-- 空状态 -->
    <div v-if="!selectedRequest" class="h-full flex flex-col items-center justify-center text-gray-600 text-center p-8">
      <RiFileTextLine size="48" class="text-gray-300 mb-4" />
      <h3 class="m-0 mb-2 text-gray-800">单击左侧请求以查看详情</h3>
      <p class="m-0 text-gray-400">选择一个请求来查看完整的请求和响应信息</p>
    </div>
    
    <!-- 请求详情 -->
    <div v-else class="h-full flex flex-col">
      <!-- 功能按钮工具栏 -->
      <GToolbar variant="compact" background="light" :buttonSpacing="12" :gap="20">
        <template #right>
          <!-- 字体设置 -->
          <GButton 
            variant="toolbar"
            size="sm"
            layout="vertical"
            @click="showFontSettings = true"
            title="字体设置"
          >
            <template #icon>
              <RiFontSize size="16" />
            </template>
            字体
          </GButton>
          
          <!-- 视图模式切换 -->
          <GButtonGroup variant="toolbar" size="sm">
            <GButton 
              variant="toolbar"
              size="sm"
              layout="vertical"
              :class="{ 'active': viewMode === 'tabs' }"
              @click="viewMode = 'tabs'"
              title="标签页视图 - 使用标签页切换请求和响应"
            >
              <template #icon>
                <RiLayoutGridLine size="16" />
              </template>
              标签页
            </GButton>
            <GButton 
              variant="toolbar"
              size="sm"
              layout="vertical"
              :class="{ 'active': viewMode === 'vertical' }"
              @click="viewMode = 'vertical'"
              title="垂直视图 - 上下分栏显示请求和响应"
            >
              <template #icon>
                <RiLayoutRowLine size="16" />
              </template>
              上下
            </GButton>
            <GButton 
              variant="toolbar"
              size="sm"
              layout="vertical"
              :class="{ 'active': viewMode === 'horizontal' }"
              @click="viewMode = 'horizontal'"
              title="水平视图 - 左右分栏显示请求和响应"
            >
              <template #icon>
                <RiLayoutColumnLine size="16" />
              </template>
              左右
            </GButton>
          </GButtonGroup>
          
          <!-- 显示模式切换 -->
          <GButtonGroup variant="toolbar" size="sm">
            <GButton 
              v-for="mode in displayModes"
              :key="mode.value"
              variant="toolbar"
              size="sm"
              layout="vertical"
              :class="{ 'active': displayMode === mode.value }"
              @click="displayMode = mode.value"
              :title="mode.label"
            >
              <template #icon>
                <component :is="mode.icon" size="16" />
              </template>
              {{ mode.text }}
            </GButton>
          </GButtonGroup>
        </template>
      </GToolbar>
      
      <!-- 请求信息单独一行 - 只在标签页模式下显示 -->
      <div v-if="viewMode === 'tabs'" class="px-4 py-2 bg-white border-b border-slate-200 flex-shrink-0">
        <div class="flex items-center gap-3">
          <GBadge :variant="getMethodVariant(selectedRequest.method)" size="sm">
            {{ selectedRequest.method }}
          </GBadge>
          <span class="text-gray-800 font-mono text-sm font-medium flex-1 overflow-hidden text-ellipsis whitespace-nowrap min-w-0" :title="selectedRequest.host + selectedRequest.path">
            {{ selectedRequest.host }}{{ selectedRequest.path }}
          </span>
        </div>
      </div>
      
      <!-- HTTP消息查看器 -->
      <HttpMessageViewer
        :request="selectedRequest"
        :response="responseData"
        :display-mode="displayMode"
        :view-mode="viewMode"
        :font-settings="fontSettings"
        @copy="handleCopy"
        @download="handleDownload"
      />
    </div>
    
    <!-- 字体设置弹窗 -->
    <FontSettingsDialog
      v-model="showFontSettings"
      :settings="fontSettings"
      @update="handleFontUpdate"
      @close="showFontSettings = false"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import HttpMessageViewer from '../repeater/HttpMessageViewer.vue'
import FontSettingsDialog from '../common/FontSettingsDialog.vue'
import GButton from '../ui/basic/GButton.vue'
import GButtonGroup from '../ui/basic/GButtonGroup.vue'
import GToolbar from '../ui/display/GToolbar.vue'
import GBadge from '../ui/display/GBadge.vue'
import { RiFileTextLine, RiFontSize, RiLayoutColumnLine, RiLayoutRowLine, RiLayoutGridLine, RiCodeLine, RiBrushLine, RiHashtag, RiComputerLine } from '@remixicon/vue'
import type { RequestItem } from '../../services/api'

// 方法样式辅助函数
const getMethodVariant = (method: string) => {
  switch (method?.toUpperCase()) {
    case 'GET': return 'method-get'
    case 'POST': return 'method-post'
    case 'PUT': return 'method-put'
    case 'DELETE': return 'method-delete'
    case 'PATCH': return 'method-patch'
    default: return 'method-other'
  }
}

// Props
interface Props {
  selectedRequest?: RequestItem | null
}

const props = defineProps<Props>()

// 状态
const viewMode = ref<'tabs' | 'vertical' | 'horizontal'>('tabs')
const displayMode = ref<'raw' | 'pretty' | 'hex' | 'render'>('raw')
const showFontSettings = ref(false)

const fontSettings = ref({
  family: 'JetBrains Mono, Monaco, Consolas, monospace',
  size: 13,
  lineHeight: 1.4
})

// 显示模式选项
const displayModes = [
  { 
    value: 'raw', 
    text: '原始', 
    label: '原始报文 - 显示原始内容，保持原有格式',
    icon: RiCodeLine 
  },
  { 
    value: 'pretty', 
    text: '美化', 
    label: '美化报文 - 格式化显示，语法高亮和缩进',
    icon: RiBrushLine 
  },
  { 
    value: 'hex', 
    text: '十六进制', 
    label: '十六进制 - 显示二进制数据的十六进制表示',
    icon: RiHashtag 
  },
  { 
    value: 'render', 
    text: '渲染', 
    label: '渲染视图 - 渲染HTML内容或显示图片',
    icon: RiComputerLine 
  }
] as const

// 计算属性
const responseData = computed(() => {
  // 有真实响应（状态码 > 0）才展示响应面板，否则为空态
  if ((props.selectedRequest?.statusCode ?? 0) > 0) {
    return props.selectedRequest
  }
  return null
})

// 事件处理
const handleFontUpdate = (settings: typeof fontSettings.value) => {
  fontSettings.value = { ...settings }
}

const handleCopy = async (data: { type: string, content: string }) => {
  try {
    await navigator.clipboard.writeText(data.content)
    // TODO: 显示成功提示
    console.log(`${data.type} 内容已复制到剪贴板`)
  } catch (error) {
    console.error('复制失败:', error)
  }
}

const handleDownload = (data: { type: string, content: string, filename: string }) => {
  const blob = new Blob([data.content], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  
  const a = document.createElement('a')
  a.href = url
  a.download = data.filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
</script>


