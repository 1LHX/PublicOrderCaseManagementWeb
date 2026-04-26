import { MAIN_STAGE_OPTIONS, WORKFLOW_STAGE_OPTIONS } from '@/constants/caseWorkflow'

const MAIN_STAGE_BY_CASE_STATUS = {
  REGISTERED: 'REGISTRATION',
  ACCEPTED: 'FILING_REVIEW',
  FILED: 'FILING_REVIEW',
  FILING_REVIEW: 'FILING_REVIEW',
  INVESTIGATING: 'INVESTIGATION',
  LEGAL_REVIEW: 'LEGAL_REVIEW',
  DECIDED: 'DECISION',
  EXECUTED: 'EXECUTION',
  ARCHIVED: 'ARCHIVE',
}

const ACTIVE_WORKFLOW_STATUS = ['PENDING', 'RUNNING', 'IN_PROGRESS']
const APPROVED_WORKFLOW_STATUS = ['APPROVED', 'COMPLETED', 'DONE', 'FINISHED', 'PASS']
const REJECTED_WORKFLOW_STATUS = ['REJECTED', 'CLOSED', 'CANCELLED', 'FAILED']

function normalizeCode(value) {
  return String(value || '').trim().toUpperCase()
}

function toTimestamp(item) {
  return new Date(item?.updatedAt || item?.createdAt || item?.startedAt || item?.startTime || 0).getTime()
}

export function getMainStageLabel(stageKey) {
  const option = MAIN_STAGE_OPTIONS.find((item) => item.key === stageKey)
  return option?.label || stageKey || '--'
}

export function getStageByCaseStatus(caseStatus) {
  return MAIN_STAGE_BY_CASE_STATUS[normalizeCode(caseStatus)] || 'REGISTRATION'
}

export function getWorkflowStageByFlowType(flowType) {
  const flowCode = normalizeCode(flowType)
  return WORKFLOW_STAGE_OPTIONS.find((item) => item.flowType === flowCode) || null
}

export function getLatestWorkflowInstance(instances = []) {
  const sorted = [...instances].sort((a, b) => toTimestamp(b) - toTimestamp(a))
  return sorted[0] || null
}

export function getActiveWorkflowInstance(instances = []) {
  const active = instances
    .filter((item) => ACTIVE_WORKFLOW_STATUS.includes(normalizeCode(item.status || item.instanceStatus)))
    .sort((a, b) => toTimestamp(b) - toTimestamp(a))
  return active[0] || null
}

export function resolveMainStage(caseDetail, workflowInstances = []) {
  const statusStage = getStageByCaseStatus(caseDetail?.status)
  const active = getActiveWorkflowInstance(workflowInstances)
  if (!active) {
    const latest = getLatestWorkflowInstance(workflowInstances)
    if (!latest) {
      return statusStage
    }

    const latestStatus = normalizeCode(latest.status || latest.instanceStatus)
    const latestConfig = getWorkflowStageByFlowType(latest.flowType)
    if (!latestConfig) {
      return statusStage
    }

    if (APPROVED_WORKFLOW_STATUS.includes(latestStatus)) {
      // Approval result is the strongest signal when backend case status lags behind workflow completion.
      return latestConfig.targetMainStageKey || statusStage
    }

    if (REJECTED_WORKFLOW_STATUS.includes(latestStatus)) {
      // Rejection rolls back to this segment entry stage.
      return latestConfig.entryMainStageKey || statusStage
    }

    return statusStage
  }
  const stageConfig = getWorkflowStageByFlowType(active.flowType)
  return stageConfig?.stageKey || statusStage
}

export function resolveApprovalState(caseDetail, workflowInstances = []) {
  const latest = getLatestWorkflowInstance(workflowInstances)
  if (!latest) {
    return {
      code: 'IDLE',
      label: '未发起审批',
      targetMainStageKey: resolveMainStage(caseDetail, workflowInstances),
      currentNode: '--',
    }
  }

  const stageConfig = getWorkflowStageByFlowType(latest.flowType)
  const workflowStatus = normalizeCode(latest.status || latest.instanceStatus)
  const currentNode = latest.currentNodeName || latest.currentNodeCode || latest.currentNodeKey || '--'
  const fallbackMainStageKey = stageConfig?.entryMainStageKey || resolveMainStage(caseDetail, workflowInstances)
  const targetMainStageKey = stageConfig?.targetMainStageKey || resolveMainStage(caseDetail, workflowInstances)

  if (ACTIVE_WORKFLOW_STATUS.includes(workflowStatus)) {
    return {
      code: 'IN_PROGRESS',
      label: '审批中',
      targetMainStageKey,
      currentNode,
    }
  }

  if (APPROVED_WORKFLOW_STATUS.includes(workflowStatus)) {
    return {
      code: 'APPROVED',
      label: `审批通过（主状态推进至${getMainStageLabel(targetMainStageKey)}）`,
      targetMainStageKey,
      currentNode,
    }
  }

  if (REJECTED_WORKFLOW_STATUS.includes(workflowStatus)) {
    return {
      code: 'REJECTED',
      label: `审批未通过（回写至${getMainStageLabel(fallbackMainStageKey)}入口）`,
      targetMainStageKey: fallbackMainStageKey,
      currentNode,
    }
  }

  return {
    code: workflowStatus || 'UNKNOWN',
    label: latest.statusName || latest.status || '审批状态未知',
    targetMainStageKey,
    currentNode,
  }
}

export function findPendingTaskByInstance(instance, pendingTasks = []) {
  if (!instance) {
    return null
  }
  const instanceId = String(instance.id || instance.instanceId || '')
  return pendingTasks.find((task) => {
    const taskInstanceId = String(task.instanceId || task.workflowInstanceId || task.caseWorkflowInstanceId || '')
    return instanceId && taskInstanceId === instanceId
  }) || null
}

