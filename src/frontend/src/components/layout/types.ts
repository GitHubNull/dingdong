// 面板状态接口
export interface PanelState {
  id: string
  title: string
  collapsed: boolean
  pinned: boolean
  component: string
  icon: string
}

// 面板布局接口
export interface PanelLayout {
  top: string[]
  left: string[]
  center: string[]
  right: string[]
  bottom: string[]
}

// 区域大小接口
export interface RegionSize {
  size: number
  min: number
  max: number
}

// 拖拽状态接口
export interface DragState {
  isDragging: boolean
  draggedPanel: string | null
  dragOverRegion: string | null
}

// 重放器数据接口
export interface RepeaterData {
  originalRequests: any[]
  replayHistory: any[]
  selectedOriginalId: string | number | null
  selectedHistoryId: string | number | null
  timestamp: number
}

// 对比差异数据接口
export interface DiffData {
  originalText: string
  modifiedText: string
  originalLabel: string
  modifiedLabel: string
}

// 布局配置接口
export interface LayoutConfig {
  regions: Record<string, RegionSize>
  panelStates: Record<string, PanelState>
  panelLayout: PanelLayout
  dragLocked: boolean
}

// 默认配置
export const DEFAULT_REGIONS: Record<string, RegionSize> = {
  top: { size: 80, min: 60, max: 200 },
  left: { size: 25, min: 15, max: 50 },
  center: { size: 73, min: 30, max: 80 },
  right: { size: 2, min: 2, max: 40 },
  bottom: { size: 120, min: 80, max: 300 }
}

export const DEFAULT_PANEL_STATES: Record<string, PanelState> = {
  toolbar: { 
    id: 'toolbar', 
    title: '叮咚 HTTP代理抓包工具', 
    collapsed: false, 
    pinned: true, 
    component: 'toolbar', 
    icon: 'fas fa-shield-alt' 
  },
  requests: { 
    id: 'requests', 
    title: '请求列表', 
    collapsed: false, 
    pinned: false, 
    component: 'requests', 
    icon: 'fas fa-list' 
  },
  content: { 
    id: 'content', 
    title: '报文内容', 
    collapsed: false, 
    pinned: false, 
    component: 'content', 
    icon: 'fas fa-code' 
  },
  tools: { 
    id: 'tools', 
    title: '工具面板', 
    collapsed: false, 
    pinned: false, 
    component: 'tools', 
    icon: 'fas fa-tools' 
  },
  status: { 
    id: 'status', 
    title: '状态信息', 
    collapsed: false, 
    pinned: false, 
    component: 'status', 
    icon: 'fas fa-info-circle' 
  }
}

export const DEFAULT_PANEL_LAYOUT: PanelLayout = {
  top: ['toolbar'],
  left: ['requests'],
  center: ['content'],
  right: ['tools'],
  bottom: ['status']
}