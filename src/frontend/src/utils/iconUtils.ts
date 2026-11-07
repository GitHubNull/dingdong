/**
 * 图标工具函数
 * 提供图标搜索、转换等便利功能
 */

// 常用RemixIcon图标分类
export const remixIconCategories = {
  media: [
    'ri-play-fill', 'ri-pause-fill', 'ri-stop-fill', 'ri-skip-forward-fill', 'ri-skip-back-fill',
    'ri-volume-up-fill', 'ri-volume-down-fill', 'ri-volume-mute-fill'
  ],
  arrows: [
    'ri-arrow-up-line', 'ri-arrow-down-line', 'ri-arrow-left-line', 'ri-arrow-right-line',
    'ri-arrow-up-s-line', 'ri-arrow-down-s-line', 'ri-arrow-left-s-line', 'ri-arrow-right-s-line'
  ],
  ui: [
    'ri-add-line', 'ri-subtract-line', 'ri-close-line', 'ri-check-line', 'ri-more-line',
    'ri-menu-line', 'ri-search-line', 'ri-filter-line', 'ri-settings-line'
  ],
  files: [
    'ri-file-line', 'ri-file-text-line', 'ri-folder-line', 'ri-folder-open-line',
    'ri-save-line', 'ri-download-line', 'ri-upload-line'
  ],
  social: [
    'ri-heart-fill', 'ri-star-fill', 'ri-thumb-up-fill', 'ri-share-line',
    'ri-bookmark-fill', 'ri-message-line', 'ri-notification-line'
  ],
  system: [
    'ri-home-line', 'ri-user-line', 'ri-lock-line', 'ri-shield-line',
    'ri-computer-line', 'ri-smartphone-line', 'ri-global-line'
  ]
}

// 将FontAwesome图标名称转换为RemixIcon名称
export const fontAwesomeToRemix = (fontAwesomeName: string): string => {
  const mapping: Record<string, string> = {
    'fas fa-play': 'ri-play-fill',
    'fas fa-pause': 'ri-pause-fill',
    'fas fa-stop': 'ri-stop-fill',
    'fas fa-search': 'ri-search-line',
    'fas fa-times': 'ri-close-line',
    'fas fa-plus': 'ri-add-line',
    'fas fa-minus': 'ri-subtract-line',
    'fas fa-edit': 'ri-edit-line',
    'fas fa-trash': 'ri-delete-bin-line',
    'fas fa-download': 'ri-download-line',
    'fas fa-upload': 'ri-upload-line',
    'fas fa-home': 'ri-home-line',
    'fas fa-user': 'ri-user-line',
    'fas fa-heart': 'ri-heart-fill',
    'fas fa-star': 'ri-star-fill',
    'fas fa-bookmark': 'ri-bookmark-fill',
    'fas fa-share': 'ri-share-line',
    'fas fa-lock': 'ri-lock-line',
    'fas fa-unlock': 'ri-lock-unlock-line'
  }
  
  return mapping[fontAwesomeName] || fontAwesomeName
}

// 搜索图标
export const searchIcons = (query: string, categories = remixIconCategories): string[] => {
  const allIcons = Object.values(categories).flat()
  if (!query.trim()) return allIcons
  
  const lowerQuery = query.toLowerCase()
  return allIcons.filter(icon => 
    icon.toLowerCase().includes(lowerQuery) ||
    icon.replace('ri-', '').replace('-', ' ').includes(lowerQuery)
  )
}

// 获取图标使用建议
export const getIconSuggestion = (context: string): string[] => {
  const suggestions: Record<string, string[]> = {
    button: ['ri-play-fill', 'ri-pause-fill', 'ri-stop-fill', 'ri-close-line'],
    navigation: ['ri-arrow-left-line', 'ri-arrow-right-line', 'ri-home-line', 'ri-menu-line'],
    form: ['ri-search-line', 'ri-check-line', 'ri-close-line', 'ri-add-line'],
    media: ['ri-play-fill', 'ri-pause-fill', 'ri-volume-up-fill', 'ri-fullscreen-line'],
    file: ['ri-file-line', 'ri-folder-line', 'ri-download-line', 'ri-upload-line'],
    user: ['ri-user-line', 'ri-lock-line', 'ri-settings-line', 'ri-notification-line']
  }
  
  return suggestions[context.toLowerCase()] || suggestions.button
}

// 验证图标是否存在
export const validateIcon = async (iconName: string): Promise<boolean> => {
  if (!iconName.startsWith('ri-')) return false
  
  try {
    const componentName = iconName
      .replace(/^ri-/, '')
      .replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())
      .replace(/^([a-z])/, (letter) => letter.toUpperCase())
    
    const fullComponentName = `Ri${componentName}`
    const iconModule = (await import('@remixicon/vue')) as unknown as Record<string, unknown>

    return typeof iconModule[fullComponentName] !== 'undefined'
  } catch {
    return false
  }
}