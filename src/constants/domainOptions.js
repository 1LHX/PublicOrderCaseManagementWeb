import { MAIN_STAGE_OPTIONS } from './caseWorkflow'

export const ROLE_OPTIONS = [
  { code: 'admin', label: '管理员', enLabel: 'Administrator' },
  { code: 'supervisor', label: '主管', enLabel: 'Supervisor' },
  { code: 'legal_officer', label: '法制员', enLabel: 'Legal Officer' },
  { code: 'police_officer', label: '民警', enLabel: 'Police Officer' },
]

export const DEPARTMENT_OPTIONS = [
  { id: 1, name: '治安大队', enName: 'Public Order Brigade' },
  { id: 2, name: '城区巡逻中队', enName: 'Urban Patrol Unit' },
  { id: 3, name: '法制中队', enName: 'Legal Affairs Unit' },
]

export const CASE_STATUS_OPTIONS = [
  { code: 'REGISTERED', label: '已登记' },
  { code: 'ACCEPTED', label: '已受理' },
  { code: 'INVESTIGATING', label: '调查中' },
  { code: 'LEGAL_REVIEW', label: '法制审核' },
  { code: 'DECIDED', label: '已裁决' },
  { code: 'EXECUTED', label: '已执行' },
  { code: 'ARCHIVED', label: '已归档' },
]

export { MAIN_STAGE_OPTIONS }

export const DECISION_RESULT_OPTIONS = [
  { code: 'FINE', label: '罚款' },
  { code: 'ORDER_RECTIFICATION', label: '责令整改' },
]

export const COERCIVE_MEASURE_OPTIONS = [
  { code: 'CM_WARN_FINE', label: '警告并罚款' },
  { code: 'CM_ORDER_RECT', label: '责令整改' },
]

export const EXECUTION_RESULT_OPTIONS = [
  { code: 'COMPLETED', label: '已完成' },
]

export const GRANULARITY_OPTIONS = [
  { code: 'DAY', label: '日' },
  { code: 'MONTH', label: '月' },
]

