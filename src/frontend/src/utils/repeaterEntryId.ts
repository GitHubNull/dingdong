/**
 * 重放条目前端唯一 id：每次「发送到重放」都新建条目（允许重复），与后端请求 id 解耦；
 * 原始后端请求 id 另存于 RequestItem.sourceRequestId。
 */
export function newRepeaterEntryId(prefix = 'repeater'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}
