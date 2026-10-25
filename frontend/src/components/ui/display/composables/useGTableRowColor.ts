export function useGTableRowColor() {
  // 行颜色标记样式
  const getRowColorClass = (record: any): string => {
    // 添加更详细的调试信息
    console.log('🎨 GTable getRowColorClass 被调用:', {
      recordId: record?.id,
      color: record?.color,
      hasColor: !!record?.color,
      recordKeys: record ? Object.keys(record) : 'null',
      fullRecord: record
    })

    if (!record || !record.color) {
      console.log('🎨 GTable 没有颜色数据，返回空字符串')
      return ''
    }

    // 根据颜色生成对应的CSS类
    const colorMap: Record<string, string> = {
      '#ff4444': 'bg-red-50 border-l-4 border-red-400',
      '#44ff44': 'bg-green-50 border-l-4 border-green-400',
      '#4444ff': 'bg-blue-50 border-l-4 border-blue-400',
      '#ffff44': 'bg-yellow-50 border-l-4 border-yellow-400'
    }

    const cssClass = colorMap[record.color] || ''
    console.log('🎨 GTable 返回CSS类:', cssClass, '对应颜色:', record.color)

    return cssClass
  }

  const getRowColorStyle = (record: any): Record<string, string> => {
    if (!record || !record.color) return {}

    console.log('🎨 GTable getRowColorStyle:', {
      recordId: record.id,
      color: record.color,
      isCustomColor: !['#ff4444', '#44ff44', '#4444ff', '#ffff44'].includes(record.color)
    })

    // 如果有自定义颜色，使用内联样式
    if (record.color && !['#ff4444', '#44ff44', '#4444ff', '#ffff44'].includes(record.color)) {
      const style = {
        backgroundColor: `${record.color}20`, // 20% opacity
        borderLeft: `4px solid ${record.color}`
      }
      console.log('🎨 GTable 返回内联样式:', style)
      return style
    }

    return {}
  }

  return {
    getRowColorClass,
    getRowColorStyle
  }
}
