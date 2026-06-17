export const statusMap = {
  pending_forming: { label: '待成型', type: 'info' },
  forming: { label: '成型中', type: 'primary' },
  forming_done: { label: '成型完成', type: 'success' },
  pending_trimming: { label: '待修口', type: 'info' },
  trimming: { label: '修口中', type: 'primary' },
  trimming_done: { label: '修口完成', type: 'success' },
  pending_testing: { label: '待试吹', type: 'info' },
  testing: { label: '试吹中', type: 'primary' },
  testing_done: { label: '试吹完成', type: 'success' },
  pending_reblowing: { label: '待复吹', type: 'warning' },
  reblowing: { label: '复吹中', type: 'primary' },
  reblowing_done: { label: '复吹完成', type: 'success' },
  repairing: { label: '返修中', type: 'warning' },
  completed: { label: '已完成', type: 'success' },
  scrapped: { label: '报废', type: 'danger' }
}

export const workstationTypeMap = {
  forming: { label: '成型工位', type: 'primary' },
  trimming: { label: '修口工位', type: 'success' },
  testing: { label: '试吹工位', type: 'warning' },
  reblowing: { label: '复吹工位', type: 'info' },
  repairing: { label: '返修工位', type: 'danger' }
}

export const abnormalThresholds = {
  pending_forming: 24,
  forming: 12,
  forming_done: 24,
  trimming: 12,
  trimming_done: 24,
  testing: 8,
  testing_done: 24,
  pending_reblowing: 8,
  reblowing: 8,
  reblowing_done: 24,
  repairing: 8
}

export const repairCountThreshold = 2
export const reblowCountThreshold = 2

export const abnormalHandleStatusMap = {
  pending: { label: '待处理', type: 'warning' },
  processing: { label: '处理中', type: 'primary' },
  completed: { label: '已处理', type: 'success' }
}

export function getAbnormalHandleStatusLabel(status) {
  if (!status) return '未跟进'
  return abnormalHandleStatusMap[status]?.label || status
}

export function getAbnormalHandleStatusType(status) {
  if (!status) return 'info'
  return abnormalHandleStatusMap[status]?.type || 'info'
}

export function getStatusLabel(status) {
  return statusMap[status]?.label || status
}

export function getStatusType(status) {
  return statusMap[status]?.type || 'info'
}

export function getWorkstationTypeLabel(type) {
  return workstationTypeMap[type]?.label || type
}

export function getAbnormalReasonText(reason) {
  return reason
}

export function formatHoursInStatus(hours) {
  if (!hours && hours !== 0) return '-'
  if (hours < 1) return `${Math.round(hours * 60)}分钟`
  if (hours < 24) return `${Math.round(hours)}小时`
  const days = Math.floor(hours / 24)
  const remainHours = Math.round(hours % 24)
  return `${days}天${remainHours}小时`
}
