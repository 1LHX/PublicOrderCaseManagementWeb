<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { listCaseProcessesApi, listCasesApi, getCaseDetailApi } from '@/api/cases'
import {
  approveWorkflowTaskApi,
  listCaseWorkflowsApi,
  listMyPendingWorkflowTasksApi,
  rejectWorkflowTaskApi,
  startCaseWorkflowApi,
} from '@/api/workflows'
import { WORKFLOW_STAGE_OPTIONS } from '@/constants/caseWorkflow'
import { useAuthStore } from '@/store/auth'
import { formatDateTime } from '@/utils/format'
import { getUserRoleKey, hasPermission } from '@/utils/permissions'
import {
  findPendingTaskByInstance,
  getActiveWorkflowInstance,
  getMainStageLabel,
  resolveApprovalState,
  resolveMainStage,
} from '@/utils/caseStateMachine'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const cases = ref([])
const selectedCaseId = ref('')
const selectedStageKey = ref(route.query.stage ? String(route.query.stage) : 'ACCEPTANCE_REVIEW')
const caseDetail = ref(null)
const workflowInstances = ref([])
const pendingTasks = ref([])
const processes = ref([])

const loading = ref(false)
const submitting = ref(false)
const message = ref('')
const errorMessage = ref('')
const workflowWarning = ref('')

const startComment = ref('')
const actionComment = ref('')

const START_ACTION_LABELS = {
  ACCEPTANCE_REVIEW: '发起受案审批',
  FILING_REVIEW: '发起立案审批',
  LEGAL_REVIEW: '请求法制审核',
  DECISION: '发起裁决审批',
  EXECUTION: '发起执行审核',
  ARCHIVE: '发起归档审批',
}

const canStartWorkflow = computed(() => hasPermission(authStore.user, 'workflowStart'))
const canApproveWorkflow = computed(() => hasPermission(authStore.user, 'workflowApprove'))
const canRejectWorkflow = computed(() => hasPermission(authStore.user, 'workflowReject'))
const userRoleKey = computed(() => getUserRoleKey(authStore.user))

const approvalStageOptions = computed(() => WORKFLOW_STAGE_OPTIONS)

const currentMainStageKey = computed(() => resolveMainStage(caseDetail.value, workflowInstances.value))
const currentMainStageLabel = computed(() => getMainStageLabel(currentMainStageKey.value))
const approvalState = computed(() => resolveApprovalState(caseDetail.value, workflowInstances.value))
const targetMainStageLabel = computed(() => getMainStageLabel(approvalState.value.targetMainStageKey))

const selectedStageConfig = computed(() =>
  approvalStageOptions.value.find((item) => item.stageKey === selectedStageKey.value) || approvalStageOptions.value[0]
)

const stageFlowInstances = computed(() =>
  workflowInstances.value.filter((item) => String(item.flowType || '').trim().toUpperCase() === String(selectedStageConfig.value.flowType || '').trim().toUpperCase())
)

const currentStageActiveInstance = computed(() => getActiveWorkflowInstance(stageFlowInstances.value))
const selectedCaseWorkflowTasks = computed(() =>
  selectedCaseId.value
    ? pendingTasks.value.filter((task) => {
        const taskCaseId = String(task.caseId || task.caseID || task.businessId || task.targetId || '')
        return !taskCaseId || taskCaseId === selectedCaseId.value
      })
    : pendingTasks.value
)

function normalizeTaskStatus(task) {
  return String(task?.status || task?.taskStatus || task?.instanceStatus || '').trim().toUpperCase()
}

function normalizeWorkflowStatus(instance) {
  return String(instance?.status || instance?.instanceStatus || '').trim().toUpperCase()
}

function isPendingWorkflowTask(task) {
  const status = normalizeTaskStatus(task)
  return !status || ['PENDING', 'TODO', 'WAITING', 'WAIT', 'READY', 'IN_PROGRESS', 'RUNNING'].includes(status)
}

function getTaskFlowType(task) {
  return String(task?.flowType || task?.workflowType || task?.processType || task?.stageKey || task?.stage || task?.flowKey || '').trim().toUpperCase()
}

function findTaskBySelectedStage(tasks = []) {
  const selectedFlowType = String(selectedStageConfig.value?.flowType || '').trim().toUpperCase()
  if (!selectedFlowType) {
    return null
  }

  return tasks.find((task) => isPendingWorkflowTask(task) && getTaskFlowType(task) === selectedFlowType) || null
}

const selectedStageLatestInstance = computed(() => {
  const sorted = [...stageFlowInstances.value].sort((a, b) => {
    const ta = new Date(a?.updatedAt || a?.createdAt || a?.startedAt || a?.startTime || 0).getTime()
    const tb = new Date(b?.updatedAt || b?.createdAt || b?.startedAt || b?.startTime || 0).getTime()
    return tb - ta
  })
  return sorted[0] || null
})

const isSelectedStageTerminal = computed(() => {
  const status = normalizeWorkflowStatus(selectedStageLatestInstance.value)
  return ['APPROVED', 'COMPLETED', 'DONE', 'FINISHED', 'PASS', 'REJECTED', 'CLOSED', 'CANCELLED', 'FAILED'].includes(status)
})

const currentStageTask = computed(() => {
  const directMatch = findPendingTaskByInstance(currentStageActiveInstance.value, selectedCaseWorkflowTasks.value)
  if (directMatch) {
    return directMatch
  }
  return findTaskBySelectedStage(selectedCaseWorkflowTasks.value)
})
const currentStageTaskId = computed(() => currentStageTask.value?.id || currentStageTask.value?.taskId || '')
const selectedStageStartLabel = computed(() => START_ACTION_LABELS[selectedStageKey.value] || '发起审批')

const canStartSelectedStage = computed(() => {
  if (!selectedStageConfig.value || !canStartWorkflow.value || currentStageActiveInstance.value) {
    return false
  }
  if (userRoleKey.value !== 'OFFICER') {
    return false
  }

  if (selectedStageConfig.value.stageKey === 'ACCEPTANCE_REVIEW') {
    return currentMainStageKey.value === 'REGISTRATION'
  }

  return (
    selectedStageConfig.value.entryMainStageKey &&
    currentMainStageKey.value === selectedStageConfig.value.entryMainStageKey
  )
})

const showEvidenceEntry = computed(() => selectedStageKey.value === 'FILING_REVIEW' && userRoleKey.value === 'OFFICER')
const showApprovalActions = computed(() => {
  if (!canApproveWorkflow.value && !canRejectWorkflow.value) {
    return false
  }
  if (currentStageTaskId.value) {
    return true
  }
  return !isSelectedStageTerminal.value
})

const canApproveRejectCurrentTask = computed(() => {
  if (!currentStageTask.value) {
    return false
  }
  return canApproveWorkflow.value || canRejectWorkflow.value
})

async function fetchCases() {
  const response = await listCasesApi({ page: 1, size: 200 })
  cases.value = response?.items || []

  const queryCaseId = String(route.query.caseId || '')
  if (queryCaseId && cases.value.some((item) => String(item.id) === queryCaseId)) {
    selectedCaseId.value = queryCaseId
    return
  }

  if (!selectedCaseId.value && cases.value.length > 0) {
    selectedCaseId.value = String(cases.value[0].id)
  }
}

async function fetchCaseContext() {
  if (!selectedCaseId.value) {
    caseDetail.value = null
    workflowInstances.value = []
    pendingTasks.value = []
    processes.value = []
    return
  }

  loading.value = true
  errorMessage.value = ''
  workflowWarning.value = ''
  try {
    const [detailData, processData] = await Promise.all([
      getCaseDetailApi(selectedCaseId.value),
      listCaseProcessesApi(selectedCaseId.value),
    ])
    caseDetail.value = detailData
    processes.value = Array.isArray(processData) ? processData : []

    try {
      const workflowData = await listCaseWorkflowsApi(selectedCaseId.value)
      workflowInstances.value = Array.isArray(workflowData) ? workflowData : []
    } catch (error) {
      workflowInstances.value = []
      if (error?.status === 403) {
        workflowWarning.value = '当前角色无审批实例查看权限，仅展示主流程信息。'
      }
    }

    if (canApproveWorkflow.value || canRejectWorkflow.value) {
      try {
        const taskData = await listMyPendingWorkflowTasksApi()
        pendingTasks.value = Array.isArray(taskData) ? taskData : []
      } catch {
        pendingTasks.value = []
      }
    } else {
      pendingTasks.value = []
    }

    const queryStage = String(route.query.stage || '')
    if (queryStage && approvalStageOptions.value.some((item) => item.stageKey === queryStage)) {
      selectedStageKey.value = queryStage
    } else {
      const matchedStage = approvalStageOptions.value.find((item) => item.stageKey === currentMainStageKey.value)
      if (matchedStage) {
        selectedStageKey.value = matchedStage.stageKey
      }
    }
  } catch (error) {
    errorMessage.value = error.message || '流程数据加载失败。'
    caseDetail.value = null
    workflowInstances.value = []
    pendingTasks.value = []
    processes.value = []
  } finally {
    loading.value = false
  }
}

async function runAction(action, failMessage) {
  if (!selectedCaseId.value) {
    return
  }
  submitting.value = true
  message.value = ''
  errorMessage.value = ''
  try {
    await action()
    await fetchCaseContext()
    message.value = '操作成功。'
  } catch (error) {
    errorMessage.value = error.message || failMessage
  } finally {
    submitting.value = false
  }
}

async function refreshWorkflowContext() {
  await fetchCaseContext()
}

async function handleStartWorkflow() {
  if (!selectedCaseId.value || !selectedStageConfig.value) {
    return
  }
  await runAction(
    () =>
      startCaseWorkflowApi(selectedCaseId.value, selectedStageConfig.value.flowType, {
        comment: startComment.value || undefined,
      }),
    `${selectedStageConfig.value.label}发起失败。`
  )
}

function openCaseDetailForEvidence() {
  if (!selectedCaseId.value) {
    return
  }
  router.push({
    name: 'case-view',
    params: { id: selectedCaseId.value },
    query: { from: 'process' },
  })
}

function syncRouteQuery() {
  router.replace({
    name: 'process',
    query: {
      ...route.query,
      caseId: selectedCaseId.value || undefined,
      stage: selectedStageKey.value || undefined,
    },
  })
}

watch([selectedCaseId, selectedStageKey], syncRouteQuery)
watch(selectedCaseId, fetchCaseContext)

onMounted(async () => {
  try {
    await fetchCases()
    await fetchCaseContext()
  } catch (error) {
    errorMessage.value = error.message || '初始化失败。'
  }
})
</script>

<template>
  <section>
    <h2>案件流程跟踪</h2>

    <div class="card">
      <div class="form-row">
        <div>
          <label>案件</label>
          <select v-model="selectedCaseId" class="select">
            <option value="">请选择案件</option>
            <option v-for="item in cases" :key="item.id" :value="String(item.id)">
              {{ item.caseNumber }} - {{ item.title }}
            </option>
          </select>
        </div>
        <div>
          <label>流程步骤</label>
          <select v-model="selectedStageKey" class="select">
            <option v-for="item in approvalStageOptions" :key="item.stageKey" :value="item.stageKey">
              {{ item.label }}
            </option>
          </select>
        </div>
      </div>

      <div class="grid-2" style="margin-top: 10px;">
        <div><strong>主状态（当前）：</strong>{{ currentMainStageLabel }}</div>
        <div><strong>审批状态（预修改）：</strong>{{ approvalState.label }}</div>
        <div><strong>当前审批节点：</strong>{{ approvalState.currentNode || '--' }}</div>
        <div><strong>目标业务阶段：</strong>{{ targetMainStageLabel }}</div>
      </div>

      <p v-if="message" style="color: var(--ok); margin-top: 8px;">{{ message }}</p>
      <p v-if="errorMessage" class="error-text" style="margin-top: 8px;">{{ errorMessage }}</p>
      <p v-if="workflowWarning" class="helper-text" style="margin-top: 8px;">{{ workflowWarning }}</p>
    </div>

    <div class="card" style="margin-top: 14px;">
      <h3>{{ selectedStageConfig.label }}审批</h3>
      <p class="helper-text">
        审批规则：未批准/打回不会直接改主状态到终态，会关闭当前审批实例并回写到该段入口状态；批准通过才推进主状态到下一业务阶段。
      </p>

      <div v-if="canStartSelectedStage" style="margin-top: 10px;">
        <label>发起审批意见</label>
        <textarea v-model.trim="startComment" class="textarea" placeholder="可选意见" />
        <button
          class="btn btn-primary"
          type="button"
          style="margin-top: 8px;"
          :disabled="submitting"
          @click="handleStartWorkflow"
        >
          {{ selectedStageStartLabel }}
        </button>
      </div>

      <div v-if="showEvidenceEntry" style="margin-top: 10px;">
        <label>立案材料准备</label>
        <p class="helper-text" style="margin-top: 4px;">请先进入案件查看页，再查看/录入本案件证据。</p>
        <button class="btn btn-secondary" type="button" style="margin-top: 8px;" @click="openCaseDetailForEvidence">
          前往案件查看
        </button>
      </div>

      <div v-if="showApprovalActions" style="margin-top: 10px;">
        <label>审批意见</label>
        <textarea v-model.trim="actionComment" class="textarea" placeholder="审批通过/驳回意见" />
        <div style="display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap;">
          <button
            class="btn btn-secondary"
            type="button"
            :disabled="submitting || !canApproveWorkflow || !canApproveRejectCurrentTask || !currentStageTaskId"
            @click="runAction(() => approveWorkflowTaskApi(currentStageTaskId, { comment: actionComment || undefined }), '审批通过失败。')"
          >审批通过</button>
          <button
            class="btn btn-danger"
            type="button"
            :disabled="submitting || !canRejectWorkflow || !canApproveRejectCurrentTask || !currentStageTaskId"
            @click="runAction(() => rejectWorkflowTaskApi(currentStageTaskId, { comment: actionComment || undefined }), '审批驳回失败。')"
          >审批驳回</button>
        </div>
        <p class="helper-text" style="margin-top: 8px;">
          当前待办任务：{{ currentStageTaskId || '无' }}
        </p>
        <p v-if="canApproveWorkflow && !currentStageTaskId" class="helper-text" style="margin-top: 4px; color: #b45309;">
          已有审批权限，但未匹配到当前阶段待办。
          请先确认：1）该案件的立案审批已由民警发起；2）当前账号是法制员或主管；3）点击重新拉取待办后仍无任务，再检查后端是否已把任务分派给当前角色。
        </p>
        <div v-if="canApproveWorkflow && !currentStageTaskId" style="margin-top: 8px; display: flex; gap: 8px; flex-wrap: wrap;">
          <button class="btn btn-secondary" type="button" :disabled="submitting || loading" @click="refreshWorkflowContext">
            重新拉取待办
          </button>
        </div>
      </div>

      <p v-else-if="(canApproveWorkflow || canRejectWorkflow) && isSelectedStageTerminal" class="helper-text" style="margin-top: 10px; color: var(--ok);">
        当前审批段已结束（已通过或已驳回），无可处理待办任务。
      </p>

      <p v-else class="helper-text" style="margin-top: 10px;">
        当前角色无审批处理权限，请等待审批节点流转到对应角色。
      </p>
    </div>

    <div class="card" style="margin-top: 14px;">
      <h3>流程时间线</h3>
      <div v-if="loading">加载中...</div>
      <div v-else-if="processes.length === 0" class="helper-text">暂无流程记录。</div>
      <div v-else class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>节点</th>
              <th>时间</th>
              <th>操作人</th>
              <th>备注</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in processes" :key="item.id || `${item.node || item.status}-${item.operatedAt}`">
              <td>{{ item.node || item.action || item.status || '--' }}</td>
              <td>{{ formatDateTime(item.operatedAt || item.time || item.createdAt) }}</td>
              <td>{{ item.operatorName || item.operator || '--' }}</td>
              <td>{{ item.comment || item.note || '--' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>
