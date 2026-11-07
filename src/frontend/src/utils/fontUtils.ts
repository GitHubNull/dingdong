/**
 * 字体大小自适应工具函数
 * 根据屏幕分辨率和设备像素比计算合适的字体大小
 */

export interface FontSizeConfig {
  base: number;
  min: number;
  max: number;
}

/**
 * 根据屏幕分辨率自动计算字体大小
 * @param config 字体大小配置
 * @returns 计算出的字体大小（像素）
 */
export function getResponsiveFontSize(config: FontSizeConfig = { base: 13, min: 10, max: 36 }): number {
  const width = window.innerWidth;
  const dpr = window.devicePixelRatio || 1;
  
  // 基于屏幕分辨率计算基础字体大小
  let fontSize = config.base;
  
  // 根据屏幕宽度调整字体大小
  if (width >= 3840) {
    // 4K 显示器 (3840x2160)
    fontSize = config.base + 4;
  } else if (width >= 2560) {
    // 2K 显示器 (2560x1440)
    fontSize = config.base + 3;
  } else if (width >= 1920) {
    // 1080p 显示器 (1920x1080)
    fontSize = config.base + 2;
  } else if (width >= 1440) {
    // 较小显示器 (1440x900)
    fontSize = config.base + 1;
  } else if (width >= 1280) {
    // 标准显示器 (1280x720)
    fontSize = config.base;
  } else {
    // 小屏幕
    fontSize = config.base - 1;
  }
  
  // 根据设备像素比进行微调
  if (dpr >= 3) {
    fontSize += 2;
  } else if (dpr >= 2) {
    fontSize += 1;
  } else if (dpr >= 1.5) {
    fontSize += 0.5;
  }
  
  // 确保字体大小在合理范围内
  fontSize = Math.max(config.min, Math.min(config.max, fontSize));
  
  return Math.round(fontSize);
}

/**
 * 监听窗口大小变化，自动调整字体大小
 * @param callback 字体大小变化回调函数
 * @param config 字体大小配置
 * @returns 清理函数
 */
export function watchResponsiveFontSize(
  callback: (fontSize: number) => void,
  config: FontSizeConfig = { base: 13, min: 10, max: 36 }
): () => void {
  let timeoutId: NodeJS.Timeout;
  
  const handleResize = () => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      const newSize = getResponsiveFontSize(config);
      callback(newSize);
    }, 300); // 300ms 防抖
  };
  
  window.addEventListener('resize', handleResize);
  
  // 返回清理函数
  return () => {
    window.removeEventListener('resize', handleResize);
    clearTimeout(timeoutId);
  };
}

/**
 * 获取推荐的字体系列列表
 */
export const FONT_FAMILIES = [
  {
    label: 'Monaco (Mac)',
    value: 'Monaco, Menlo, "Ubuntu Mono", monospace',
    description: 'macOS 默认等宽字体'
  },
  {
    label: 'Consolas (Windows)',
    value: 'Consolas, "Courier New", monospace',
    description: 'Windows 推荐等宽字体'
  },
  {
    label: 'Source Code Pro',
    value: '"Source Code Pro", "SF Mono", monospace',
    description: 'Adobe 开源等宽字体'
  },
  {
    label: 'JetBrains Mono',
    value: '"JetBrains Mono", "Fira Code", monospace',
    description: 'JetBrains 开发的等宽字体'
  },
  {
    label: 'Fira Code',
    value: '"Fira Code", "Source Code Pro", monospace',
    description: '支持连字符的等宽字体'
  },
  {
    label: 'Ubuntu Mono',
    value: '"Ubuntu Mono", "Liberation Mono", monospace',
    description: 'Ubuntu 系统等宽字体'
  }
];

/**
 * 字体设置的本地存储键名
 */
export const FONT_STORAGE_KEYS = {
  FONT_SIZE: 'http-viewer-font-size',
  FONT_FAMILY: 'http-viewer-font-family',
  AUTO_RESIZE: 'http-viewer-auto-resize'
};

/**
 * 保存字体设置到本地存储
 */
export function saveFontSettings(fontSize: number, fontFamily: string, autoResize = true): void {
  localStorage.setItem(FONT_STORAGE_KEYS.FONT_SIZE, String(fontSize));
  localStorage.setItem(FONT_STORAGE_KEYS.FONT_FAMILY, fontFamily);
  localStorage.setItem(FONT_STORAGE_KEYS.AUTO_RESIZE, String(autoResize));
}

/**
 * 从本地存储加载字体设置
 */
export function loadFontSettings(): { fontSize: number; fontFamily: string; autoResize: boolean } {
  const savedFontSize = localStorage.getItem(FONT_STORAGE_KEYS.FONT_SIZE);
  const savedFontFamily = localStorage.getItem(FONT_STORAGE_KEYS.FONT_FAMILY);
  const savedAutoResize = localStorage.getItem(FONT_STORAGE_KEYS.AUTO_RESIZE);
  
  return {
    fontSize: savedFontSize ? parseInt(savedFontSize) : getResponsiveFontSize(),
    fontFamily: savedFontFamily || FONT_FAMILIES[0].value,
    autoResize: savedAutoResize !== null ? savedAutoResize === 'true' : true
  };
}