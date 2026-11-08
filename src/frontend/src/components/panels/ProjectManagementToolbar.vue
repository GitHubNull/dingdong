<template>
  <div class="project-management-toolbar">
    <!-- 项目区域 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiFolderOpenLine size="16" class="text-blue-600 mr-2" />
        <span class="font-medium">{{ t('common.project.title') }}</span>
      </div>
      
      <div class="section-content">
        <button class="toolbar-btn primary" @click="newProject">
          <RiAddLine size="16" class="mr-2" />
          {{ t('common.project.newProject') }}
        </button>
        
        <button class="toolbar-btn" @click="openProject" :title="t('common.project.openProject')" :aria-label="t('common.project.openProject')">
          <RiFolderOpenLine size="16" class="mr-2" />
          {{ t('common.project.openProject') }}
        </button>
        
        <button class="toolbar-btn" @click="saveProject" :disabled="!hasActiveProject">
          <RiSaveLine size="16" class="mr-2" />
          {{ t('common.project.saveProject') }}
        </button>
        
        <button class="toolbar-btn" @click="exportProject" :disabled="!hasActiveProject">
          <RiDownloadLine size="16" class="mr-2" />
          {{ t('common.project.exportProject') }}
        </button>
      </div>
    </div>

    <!-- 项目信息 -->
    <div class="toolbar-section" v-if="currentProject">
      <div class="section-header">
        <RiInformationLine size="16" class="text-green-600 mr-2" />
        <span class="font-medium">{{ t('common.project.info') }}</span>
      </div>
      
      <div class="section-content">
        <div class="project-info">
          <div class="info-item">
            <span class="label">{{ t('common.project.name') }}</span>
            <span class="value">{{ currentProject.name }}</span>
          </div>
          <div class="info-item">
            <span class="label">{{ t('common.project.createdAt') }}</span>
            <span class="value">{{ formatDate(currentProject.createdAt) }}</span>
          </div>
          <div class="info-item">
            <span class="label">{{ t('common.project.requestCount') }}</span>
            <span class="value">{{ currentProject.requestCount || 0 }}</span>
          </div>
          <div class="info-item">
            <span class="label">{{ t('common.project.fileSize') }}</span>
            <span class="value">{{ formatFileSize(currentProject.fileSize || 0) }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 快速操作 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiLightbulbLine size="16" class="text-yellow-600 mr-2" />
        <span class="font-medium">{{ t('common.project.quickActions') }}</span>
      </div>
      
      <div class="section-content">
        <button class="toolbar-btn" @click="clearRequests">
          <RiDeleteBinLine size="16" class="mr-2" />
          {{ t('common.legacy.clearRequests') }}
        </button>
        
        <button class="toolbar-btn" @click="importRequests">
          <RiUploadLine size="16" class="mr-2" />
          {{ t('common.legacy.importRequests') }}
        </button>
        
        <button class="toolbar-btn" @click="exportRequests">
          <RiExportLine size="16" class="mr-2" />
          {{ t('common.legacy.exportRequests') }}
        </button>
      </div>
    </div>

    <!-- 最近项目 -->
    <div class="toolbar-section">
      <div class="section-header">
        <RiHistoryLine size="16" class="text-purple-600 mr-2" />
        <span class="font-medium">{{ t('common.project.recent') }}</span>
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
          {{ t('common.project.empty') }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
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
const { t } = useI18n()
const currentProject = ref<Project | null>(null)
const recentProjects = ref<Project[]>([])

// 计算属性
const hasActiveProject = computed(() => !!currentProject.value)

// 项目操作方法
const newProject = async () => {
  const projectName = prompt(t('common.project.enterName'))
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
    console.log('Open project file dialog')
    // Simulate opening a project
    const mockProject: Project = {
      id: 'mock-project',
      name: t('common.project.sampleProject'),
      createdAt: new Date(Date.now() - 86400000),
      lastOpened: new Date(),
      requestCount: 150,
      fileSize: 2048000
    }
    currentProject.value = mockProject
    addToRecentProjects(mockProject)
  } catch (error) {
    console.error('Open project failed:', error)
  }
}

const saveProject = async () => {
  if (!currentProject.value) return
  
  try {
    console.log('Save project:', currentProject.value)
    // 这里调用保存API
    alert(t('common.project.saveOk'))
  } catch (error) {
    console.error('Save project failed:', error)
    alert(t('common.project.saveFail') + (error as Error).message)
  }
}

const exportProject = async () => {
  if (!currentProject.value) return
  
  try {
    console.log('Export project:', currentProject.value)
    // 这里调用导出API
    alert(t('common.project.exportOk'))
  } catch (error) {
    console.error('Export project failed:', error)
    alert(t('common.project.exportFail') + (error as Error).message)
  }
}

const clearRequests = async () => {
  if (!confirm(t('common.legacy.clearConfirm'))) return
  
  try {
    console.log('Clear requests')
    // 这里调用清空API
    if (currentProject.value) {
      currentProject.value.requestCount = 0
    }
    alert(t('common.project.clearOk'))
  } catch (error) {
    console.error('Clear requests failed:', error)
    alert(t('common.legacy.clearFailed') + (error as Error).message)
  }
}

const importRequests = async () => {
  try {
    console.log('Import requests')
    // 这里调用文件选择和导入API
    alert(t('common.project.importOk'))
  } catch (error) {
    console.error('Import requests failed:', error)
    alert(t('common.legacy.importFailed') + (error as Error).message)
  }
}

const exportRequests = async () => {
  try {
    console.log('Export requests')
    // 这里调用导出API
    alert(t('common.project.exportReqOk'))
  } catch (error) {
    console.error('Export requests failed:', error)
    alert(t('common.legacy.exportFailed') + (error as Error).message)
  }
}

const openRecentProject = async (project: Project) => {
  try {
    currentProject.value = { ...project, lastOpened: new Date() }
    addToRecentProjects(currentProject.value)
    console.log('打开最近项目:', project)
  } catch (error) {
    console.error('打开最近项目失败:', error)
    alert(t('common.project.openFail') + (error as Error).message)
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