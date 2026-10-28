import { computed, ref, watch } from 'vue'

interface GTableSelectionProps {
  dataSource: any[]
  selectedRowKeys?: string[]
}

export function useGTableSelection(
  props: GTableSelectionProps,
  getRowKey: (record: any, index: number) => string | number,
  emitSelectionChange: (selectedRowKeys: (string | number)[], selectedRows: any[]) => void
) {
  // 选择状态
  const selectedRowKeys = ref<(string | number)[]>(props.selectedRowKeys || [])

  // 外部选择变化（删除、快捷键全选、关闭多选清空等）同步到表格勾选状态
  watch(() => props.selectedRowKeys, (keys) => {
    selectedRowKeys.value = keys ? [...keys] : []
  })

  // 全选状态计算
  const allSelected = computed(() => {
    if (props.dataSource.length === 0) return false
    return props.dataSource.length > 0 && selectedRowKeys.value.length === props.dataSource.length
  })

  const indeterminate = computed(() => {
    return selectedRowKeys.value.length > 0 && selectedRowKeys.value.length < props.dataSource.length
  })

  // 单个行选择处理
  const handleRowSelection = (record: any, index: number, event: Event) => {
    const target = event.target as HTMLInputElement
    const checked = target.checked
    const rowKey = getRowKey(record, index)

    if (checked) {
      // 添加到选中列表
      if (!selectedRowKeys.value.includes(rowKey)) {
        selectedRowKeys.value.push(rowKey)
      }
    } else {
      // 从选中列表移除
      const keyIndex = selectedRowKeys.value.indexOf(rowKey)
      if (keyIndex > -1) {
        selectedRowKeys.value.splice(keyIndex, 1)
      }
    }

    emitSelectionChange(selectedRowKeys.value, props.dataSource.filter((_, filterIndex) =>
      selectedRowKeys.value.includes(getRowKey(props.dataSource[filterIndex], filterIndex))
    ))
  }

  // 全选处理
  const handleSelectAll = (event: Event) => {
    const target = event.target as HTMLInputElement
    const checked = target.checked

    if (checked) {
      // 全选 - 选择所有行
      selectedRowKeys.value = props.dataSource.map((record, index) => getRowKey(record, index))
    } else {
      // 取消全选
      selectedRowKeys.value = []
    }

    emitSelectionChange(selectedRowKeys.value, props.dataSource.filter((_, filterIndex) =>
      selectedRowKeys.value.includes(getRowKey(props.dataSource[filterIndex], filterIndex))
    ))
  }

  return {
    selectedRowKeys,
    allSelected,
    indeterminate,
    handleRowSelection,
    handleSelectAll
  }
}
