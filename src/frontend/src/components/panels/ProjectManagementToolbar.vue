<template>
  <div class="project-management-toolbar">
    <!-- 项目区域 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiFolderOpenLine size="16" class="text-blue-600 mr-2" />
        <span class="font-medium">项目管理</span>
      </div>
      
      <div class="section-content">
        <button class="toolbar-btn primary" @click="newProject">
          <RiAddLine size="16" class="mr-2" />
          新建项目
        </button>
        
        <button class="toolbar-btn" @click="openProject" title="打开项目" aria-label="打开项目">
          <RiFolderOpenLine size="16" class="mr-2" />
          打开项目
        </button>
        
        <button class="toolbar-btn" @click="saveProject" :disabled="!hasActiveProject">
          <RiSaveLine size="16" class="mr-2" />
          保存项目
        </button>
        
        <button class="toolbar-btn" @click="exportProject" :disabled="!hasActiveProject">
          <RiDownloadLine size="16" class="mr-2" />
          导出项目
        </button>
      </div>
    </div>

    <!-- 项目信息 -->
    <div class="toolbar-section" v-if="currentProject">
      <div class="section-header">
        <RiInformationLine size="16" class="text-green-600 mr-2" />
        <span class="font-medium">项目信息</span>
      </div>
      
      <div class="section-content">
        <div class="project-info">
          <div class="info-item">
            <span class="label">项目名称:</span>
            <span class="value">{{ currentProject.name }}</span>
          </div>
          <div class="info-item">
            <span class="label">创建时间:</span>
            <span class="value">{{ formatDate(currentProject.createdAt) }}</span>
          </div>
          <div class="info-item">
            <span class="label">请求数量:</span>
            <span class="value">{{ currentProject.requestCount || 0 }}</span>
          </div>
          <div class="info-item">
            <span class="label">文件大小:</span>
            <span class="value">{{ formatFileSize(currentProject.fileSize || 0) }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 快速操作 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiLightbulbLine size="16" class="text-yellow-600 mr-2" />
        <span class="font-medium">快速操作</span>
      </div>
      
      <div class="section-content">
        <button class="toolbar-btn" @click="clearRequests">
          <RiDeleteBinLine size="16" class="mr-2" />
          清空请求
        </button>
        
        <button class="toolbar-btn" @click="importRequests">
          <RiUploadLine size="16" class="mr-2" />
          导入请求
        </button>
        
        <button class="toolbar-btn" @click="exportRequests">
          <RiExportLine size="16" class="mr-2" />
          导出请求
        </button>
      </div>
    </div>

    <!-- 最近项目 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiHistoryLine size="16" class="text-purple-600 mr-2" />
        <span class="font-medium">最近项目</span>
      </div>
      
      <div class="section-content">
        <div class="recent-projects" v-if="recentProjects.length > 0">
          <button 
            v-for="project in recentProjects" 
            :key="project.id"
            class="recent-project-btn"
            @click="openRecentProject(project)"
          >
            <RiFileLine size="14" class="mr-2" />
            <span>{{ project.name }}</span>
            <small class="text-xs text-gray-500">{{ formatDate(project.lastOpened) }}</small>
          </button>
        </div>
        <div v-else class="text-gray-500 text-sm text-center py-4">
          暂无最近项目
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { 
  RiFolderOpenLine, RiAddLine, RiSaveLine, RiDownloadLine, 
  RiInformationLine, RiLightbulbLine, RiDeleteBinLine, RiUploadLine,
  RiExportLine, RiHistoryLine, RiFileLine
} from '@remixicon/vue'

// 项目接口
interface Project {
  id: string
  name: string
  path?: string
  createdAt: Date
  lastOpened: Date
  requestCount?: number
  fileSize?: number
}

// 响应式数据
const currentProject = ref<Project | null>(null)
const recentProjects = ref<Project[]>([])

// 计算属性
const hasActiveProject = computed(() => !!currentProject.value)

// 项目操作方法
const newProject = async () => {
  const projectName = prompt('请输入项目名称:')
  if (!projectName) return

  const newProj: Project = {
    id: Date.now().toString(),
    name: projectName,
    createdAt: new Date(),
    lastOpened: new Date(),
    requestCount: 0,
    fileSize: 0
  }
  
  currentProject.value = newProj
  addToRecentProjects(newProj)
  console.log('创建新项目:', newProj)
}

const openProject = async () => {
  try {
    // 这里应该调用文件选择对话框
    console.log('打开项目文件选择对话框')
    // 模拟打开项目
    const mockProject: Project = {
      id: 'mock-project',
      name: '示例项目',
      createdAt: new Date(Date.now() - 86400000),
      lastOpened: new Date(),
      requestCount: 150,
      fileSize: 2048000
    }
    currentProject.value = mockProject
    addToRecentProjects(mockProject)
  } catch (error) {
    console.error('打开项目失败:', error)
  }
}

const saveProject = async () => {
  if (!currentProject.value) return
  
  try {
    console.log('保存项目:', currentProject.value)
    // 这里调用保存API
    alert('项目保存成功!')
  } catch (error) {
    console.error('保存项目失败:', error)
    alert('保存项目失败: ' + (error as Error).message)
  }
}

const exportProject = async () => {
  if (!currentProject.value) return
  
  try {
    console.log('导出项目:', currentProject.value)
    // 这里调用导出API
    alert('项目导出成功!')
  } catch (error) {
    console.error('导出项目失败:', error)
    alert('导出项目失败: ' + (error as Error).message)
  }
}

const clearRequests = async () => {
  if (!confirm('确定要清空所有请求吗？此操作无法撤销。')) return
  
  try {
    console.log('清空请求')
    // 这里调用清空API
    if (currentProject.value) {
      currentProject.value.requestCount = 0
    }
    alert('请求清空成功!')
  } catch (error) {
    console.error('清空请求失败:', error)
    alert('清空请求失败: ' + (error as Error).message)
  }
}

const importRequests = async () => {
  try {
    console.log('导入请求')
    // 这里调用文件选择和导入API
    alert('请求导入成功!')
  } catch (error) {
    console.error('导入请求失败:', error)
    alert('导入请求失败: ' + (error as Error).message)
  }
}

const exportRequests = async () => {
  try {
    console.log('导出请求')
    // 这里调用导出API
    alert('请求导出成功!')
  } catch (error) {
    console.error('导出请求失败:', error)
    alert('导出请求失败: ' + (error as Error).message)
  }
}

const openRecentProject = async (project: Project) => {
  try {
    currentProject.value = { ...project, lastOpened: new Date() }
    addToRecentProjects(currentProject.value)
    console.log('打开最近项目:', project)
  } catch (error) {
    console.error('打开最近项目失败:', error)
    alert('打开项目失败: ' + (error as Error).message)
  }
}

// 工具方法
const addToRecentProjects = (project: Project) => {
  const existing = recentProjects.value.findIndex(p => p.id === project.id)
  if (existing >= 0) {
    recentProjects.value.splice(existing, 1)
  }
  recentProjects.value.unshift(project)
  
  // 只保留最近5个项目
  if (recentProjects.value.length > 5) {
    recentProjects.value = recentProjects.value.slice(0, 5)
  }
  
  // 保存到localStorage
  localStorage.setItem('recentProjects', JSON.stringify(recentProjects.value))
}

const formatDate = (date: Date): string => {
  return new Date(date).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`
}

// 生命周期
onMounted(() => {
  // 从localStorage恢复最近项目
  try {
    const stored = localStorage.getItem('recentProjects')
    if (stored) {
      recentProjects.value = JSON.parse(stored).map((p: any) => ({
        ...p,
        createdAt: new Date(p.createdAt),
        lastOpened: new Date(p.lastOpened)
      }))
    }
  } catch (error) {
    console.warn('恢复最近项目失败:', error)
  }
})
</script>

<style scoped>
.project-management-toolbar {
  @apply h-full w-full bg-white border-r border-gray-200 p-4 overflow-y-auto;
}

.toolbar-section {
  @apply mb-6;
}

.section-header {
  @apply flex items-center mb-3 pb-2 border-b border-gray-100;
}

.section-content {
  @apply space-y-2;
}

.toolbar-btn {
  @apply w-full flex items-center justify-start px-3 py-2 text-sm text-gray-700 
         bg-white border border-gray-200 rounded hover:bg-gray-50 hover:border-gray-300 
         transition-colors disabled:opacity-50 disabled:cursor-not-allowed;
}

.toolbar-btn.primary {
  @apply bg-blue-600 text-white border-blue-600 hover:bg-blue-700 hover:border-blue-700;
}

.project-info {
  @apply space-y-2;
}

.info-item {
  @apply flex justify-between text-sm;
}

.label {
  @apply text-gray-600 font-medium;
}

.value {
  @apply text-gray-900;
}

.recent-projects {
  @apply space-y-1;
}

.recent-project-btn {
  @apply w-full flex flex-col items-start px-3 py-2 text-sm text-gray-700 
         bg-white border border-gray-200 rounded hover:bg-gray-50 hover:border-gray-300 
         transition-colors;
}
</style>