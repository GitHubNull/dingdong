import type { HammerStartParams, HammerTemplate } from './hammerTypes'
import { MockWebDebugBase } from './mockWebDebugBase'

/**
 * 调试桥支持并发测试命令；hammer:* 事件经服务端转发，
 * 由 WebDebugAdapter 的 EVENT_MAP 映射到 hammer*。
 */
export abstract class HammerWebDebugBase extends MockWebDebugBase {
  listHammerTemplates(): Promise<HammerTemplate[]> {
    return this.wsTransport().invoke('list_hammer_templates')
  }

  validateHammerScript(scriptText: string): Promise<void> {
    return this.wsTransport().invoke('validate_hammer_script', { script_text: scriptText })
  }

  startHammer(params: HammerStartParams): Promise<void> {
    return this.wsTransport().invoke('start_hammer', { params })
  }

  stopHammer(): Promise<void> {
    return this.wsTransport().invoke('stop_hammer')
  }

  hammerStatus(): Promise<{ running: boolean }> {
    return this.wsTransport().invoke('hammer_status')
  }
}
