export const MAIN_STAGE_OPTIONS = [
  { key: 'REGISTRATION', label: '报案登记' },
  { key: 'ACCEPTANCE_REVIEW', label: '受案审查' },
  { key: 'FILING_REVIEW', label: '立案' },
  { key: 'INVESTIGATION', label: '调查取证' },
  { key: 'LEGAL_REVIEW', label: '法制审核' },
  { key: 'DECISION', label: '裁决' },
  { key: 'EXECUTION', label: '执行' },
  { key: 'ARCHIVE', label: '归档' },
]

export const WORKFLOW_STAGE_OPTIONS = [
  {
    stageKey: 'ACCEPTANCE_REVIEW',
    flowType: 'ACCEPTANCE_REVIEW',
    label: '受案审查',
    entryMainStageKey: 'REGISTRATION',
    targetMainStageKey: 'FILING_REVIEW',
  },
  {
    stageKey: 'FILING_REVIEW',
    flowType: 'FILING_REVIEW',
    label: '立案审批',
    entryMainStageKey: 'FILING_REVIEW',
    targetMainStageKey: 'INVESTIGATION',
  },
  {
    stageKey: 'LEGAL_REVIEW',
    flowType: 'LEGAL_AUDIT_REVIEW',
    label: '法制审核',
    entryMainStageKey: 'INVESTIGATION',
    targetMainStageKey: 'DECISION',
  },
  {
    stageKey: 'DECISION',
    flowType: 'DECISION_REVIEW',
    label: '裁决审批',
    entryMainStageKey: 'DECISION',
    targetMainStageKey: 'EXECUTION',
  },
  {
    stageKey: 'EXECUTION',
    flowType: 'EXECUTION_REVIEW',
    label: '执行审核',
    entryMainStageKey: 'EXECUTION',
    targetMainStageKey: 'ARCHIVE',
  },
  {
    stageKey: 'ARCHIVE',
    flowType: 'ARCHIVE_REVIEW',
    label: '归档审批',
    entryMainStageKey: 'ARCHIVE',
    targetMainStageKey: 'ARCHIVE',
  },
]

export const CASE_FLOW_AXIS = [
  { key: 'REGISTRATION', label: '报案登记', routeName: 'case-edit' },
  { key: 'ACCEPTANCE_REVIEW', label: '受案审查', routeName: 'process' },
  { key: 'FILING_REVIEW', label: '立案', routeName: 'process' },
  { key: 'INVESTIGATION', label: '调查取证', routeName: 'evidence' },
  { key: 'LEGAL_REVIEW', label: '法制审核', routeName: 'process' },
  { key: 'DECISION', label: '裁决', routeName: 'process' },
  { key: 'EXECUTION', label: '执行', routeName: 'process' },
  { key: 'ARCHIVE', label: '归档', routeName: 'process' },
]

