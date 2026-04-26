<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getCaseDetailApi, listCaseProcessesApi } from '@/api/cases'
import { listCaseWorkflowsApi } from '@/api/workflows'
import { generateCaseDocumentApi, generateCaseDocumentPlainApi } from '@/api/dashscope'
import { CASE_FLOW_AXIS } from '@/constants/caseWorkflow'
import { formatDateTime } from '@/utils/format'
import { hasPermission, canEditCase } from '@/utils/permissions'
import {
  getMainStageLabel,
  getWorkflowStageByFlowType,
  resolveApprovalState,
  resolveMainStage,
} from '@/utils/caseStateMachine'
import { useAuthStore } from '@/store/auth'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const caseId = computed(() => String(route.params.id || ''))
const loading = ref(false)
const caseDetail = ref(null)
const processes = ref([])
const workflowInstances = ref([])
const errorMessage = ref('')
const workflowWarning = ref('')
const generatingDocument = ref(false)
const documentError = ref('')
const generatedDocument = ref('')
const generatingPlainDocument = ref(false)
const plainDocumentError = ref('')
const plainDocument = ref('')

const mainStageKey = computed(() => resolveMainStage(caseDetail.value, workflowInstances.value))
const mainStageLabel = computed(() => getMainStageLabel(mainStageKey.value))
const approvalState = computed(() => resolveApprovalState(caseDetail.value, workflowInstances.value))
const approvalTargetLabel = computed(() => getMainStageLabel(approvalState.value.targetMainStageKey))
const activeStageIndex = computed(() => CASE_FLOW_AXIS.findIndex((item) => item.key === mainStageKey.value))
const canOpenCaseEvidence = computed(() => hasRoutePermission('evidence'))
const canEditThisCase = computed(() => canEditCase(authStore.user, caseDetail.value))

const latestWorkflowStageLabel = computed(() => {
  const latest = workflowInstances.value[0]
  if (!latest) {
    return '--'
  }
  const stage = getWorkflowStageByFlowType(latest.flowType)
  return stage?.label || latest.flowType || '--'
})

function resolveRouteNameByStage(item) {
  if (item.key === 'REGISTRATION' && !hasRoutePermission(item.routeName) && hasRoutePermission('process')) {
    return 'process'
  }
  return item.routeName
}

function getCurrentStageDetail(stageKey) {
  const node = String(approvalState.value.currentNode || '').trim()
  if (approvalState.value.code === 'IN_PROGRESS' && node && node !== '--') {
    return node.endsWith('中') ? node : `${node}中`
  }

  if (approvalState.value.code === 'REJECTED') {
    return '已驳回，待重新发起'
  }

  if (stageKey === 'ARCHIVE') {
    return approvalState.value.code === 'IN_PROGRESS' ? '主管审批中' : '已归档'
  }

  const stageDetails = {
    REGISTRATION: '民警登记中',
    ACCEPTANCE_REVIEW: '主管审批中',
    FILING_REVIEW: '法制员审核中',
    INVESTIGATION: '民警调查取证中',
    LEGAL_REVIEW: '法制员审核中',
    DECISION: '法制员复核中',
    EXECUTION: '法制员复核中',
    ARCHIVE: '已归档',
  }
  return stageDetails[stageKey] || ''
}

const flowAxisItems = computed(() => {
  return CASE_FLOW_AXIS.map((item, index) => {
    const state = index < activeStageIndex.value ? 'DONE' : index === activeStageIndex.value ? 'ACTIVE' : 'TODO'
    const routeName = resolveRouteNameByStage(item)
    let canOpen = state !== 'TODO' && hasRoutePermission(routeName)
    if (item.key === 'REGISTRATION') {
      canOpen = state !== 'TODO' && canEditThisCase.value
    }
    const detail = state === 'DONE' ? '已完成' : state === 'ACTIVE' ? getCurrentStageDetail(item.key) : ''
    return {
      ...item,
      routeName,
      state,
      canOpen,
      detail,
    }
  })
})

function hasRoutePermission(routeName) {
  if (routeName === 'case-edit') {
    return hasPermission(authStore.user, 'caseEdit')
  }
  if (routeName === 'process') {
    return hasPermission(authStore.user, 'menuProcess')
  }
  if (routeName === 'evidence') {
    return hasPermission(authStore.user, 'menuEvidence')
  }
  if (routeName === 'documents') {
    return hasPermission(authStore.user, 'menuDocuments')
  }
  return true
}

function jumpToStage(item) {
  if (!caseId.value) {
    return
  }
  if (!item.canOpen) {
    return
  }

  if (item.routeName === 'case-edit') {
    router.push({ name: 'case-edit', params: { id: caseId.value }, query: { stage: item.key, from: 'detail' } })
    return
  }

  router.push({ name: item.routeName, query: { caseId: caseId.value, stage: item.key, from: 'detail' } })
}

function openCaseEvidence() {
  if (!caseId.value || !canOpenCaseEvidence.value) {
    return
  }
  router.push({ name: 'evidence', query: { caseId: caseId.value, from: 'detail' } })
}

async function fetchCaseDetail() {
  if (!caseId.value) {
    return
  }
  loading.value = true
  errorMessage.value = ''
  workflowWarning.value = ''
  try {
    caseDetail.value = await getCaseDetailApi(caseId.value)

    try {
      const processData = await listCaseProcessesApi(caseId.value)
      processes.value = Array.isArray(processData) ? processData : []
    } catch {
      processes.value = []
    }

    try {
      const workflowData = await listCaseWorkflowsApi(caseId.value)
      workflowInstances.value = Array.isArray(workflowData) ? [...workflowData].sort((a, b) => {
        const ta = new Date(a?.updatedAt || a?.createdAt || a?.startedAt || 0).getTime()
        const tb = new Date(b?.updatedAt || b?.createdAt || b?.startedAt || 0).getTime()
        return tb - ta
      }) : []
    } catch (error) {
      workflowInstances.value = []
      if (error?.status === 403) {
        workflowWarning.value = '当前角色无审批实例查看权限，已降级显示主流程信息。'
      }
    }
  } catch (error) {
    errorMessage.value = error.message || '案件详情加载失败。'
    caseDetail.value = null
    processes.value = []
    workflowInstances.value = []
  } finally {
    loading.value = false
  }
}

async function generateDocument(type = 'DECISION') {
  if (!caseId.value) return

  generatingDocument.value = true
  documentError.value = ''
  generatedDocument.value = ''
  try {
    const response = await generateCaseDocumentApi(caseId.value, undefined, type)
    generatedDocument.value = response?.choices?.[0]?.message?.content || '未返回有效内容'
  } catch (error) {
    documentError.value = error.message || '生成文书失败'
  } finally {
    generatingDocument.value = false
  }
}

async function generatePlainDocument() {
  if (!caseId.value) return

  generatingPlainDocument.value = true
  plainDocumentError.value = ''
  plainDocument.value = ''
  try {
    const response = await generateCaseDocumentPlainApi(caseId.value)
    plainDocument.value = response || '未返回有效内容'
  } catch (error) {
    plainDocumentError.value = error.message || '生成文书失败'
  } finally {
    generatingPlainDocument.value = false
  }
}

onMounted(fetchCaseDetail)
</script>

<template>
  <section>
    <h2>案件查看</h2>

    <div class="card">
      <div v-if="loading">加载中...</div>
      <template v-else-if="caseDetail">
        <div class="grid-2">
          <div><strong>案件编号：</strong>{{ caseDetail.caseNumber || '--' }}</div>
          <div><strong>案件标题：</strong>{{ caseDetail.title || '--' }}</div>
          <div><strong>当前主状态：</strong>{{ mainStageLabel }}</div>
          <div><strong>审批状态：</strong>{{ approvalState.label }}</div>
          <div><strong>预修改状态：</strong>{{ approvalTargetLabel }}</div>
          <div><strong>当前审批节点：</strong>{{ approvalState.currentNode || '--' }}</div>
          <div><strong>后端状态码：</strong>{{ caseDetail.status || '--' }}</div>
          <div><strong>最新审批段：</strong>{{ latestWorkflowStageLabel }}</div>
        </div>

        <div style="margin-top: 10px;">
          <strong>流程可视化轴</strong>
          <div class="flow-axis">
            <button
              v-for="item in flowAxisItems"
              :key="item.key"
              class="stage-chip"
              :class="`stage-${item.state.toLowerCase()}`"
              type="button"
              :disabled="!item.canOpen"
              @click="jumpToStage(item)"
            >
              <span>{{ item.label }}</span>
              <small v-if="item.detail">{{ item.detail }}</small>
            </button>
          </div>
          <p class="helper-text" style="margin-top: 8px;">
            规则：仅审批通过才推进主状态；审批未通过/打回将关闭当前审批实例并回写到该段入口状态。
          </p>
          <button
            v-if="canOpenCaseEvidence"
            class="btn btn-secondary"
            type="button"
            style="margin-top: 8px;"
            @click="openCaseEvidence"
          >
            查看本案证据
          </button>
        </div>

        <div style="margin-top: 10px;">
          <strong>简要案情：</strong>
          <div class="helper-text" style="margin-top: 4px;">{{ caseDetail.briefDescription || '--' }}</div>
        </div>
      </template>
      <p v-if="errorMessage" class="error-text" style="margin-top: 8px;">{{ errorMessage }}</p>
      <p v-if="workflowWarning" class="helper-text" style="margin-top: 8px;">{{ workflowWarning }}</p>
    </div>

    <div class="card" style="margin-top: 14px;">
      <h3>流程时间线</h3>
      <div v-if="processes.length === 0" class="helper-text">暂无流程记录。</div>
      <div v-else class="table-wrap" style="margin-top: 8px;">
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

    <div class="card" style="margin-top: 14px;">
      <h3>文书生成</h3>
      <div style="margin-top: 8px; display: flex; gap: 8px;">
        <button class="btn btn-secondary" type="button" :disabled="generatingPlainDocument" @click="generatePlainDocument">
          {{ generatingPlainDocument ? '生成中...' : '生成纯文本摘要' }}
        </button>
      </div>
      <p v-if="plainDocumentError" class="error-text" style="margin-top: 8px;">{{ plainDocumentError }}</p>
      <div v-if="plainDocument" style="margin-top: 8px;">
        <pre style="white-space: pre-wrap; word-break: break-word;">{{ plainDocument }}</pre>
      </div>
    </div>
  </section>
</template>

<style scoped>
.flow-axis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 8px;
  margin-top: 8px;
}

.stage-chip {
  border: 1px solid #d1d5db;
  border-radius: 10px;
  background: #fff;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  text-align: left;
}

.stage-chip small {
  color: #64748b;
}

.stage-done {
  border-color: #93c5fd;
  background: #eff6ff;
}

.stage-active {
  border-color: #10b981;
  background: #ecfdf5;
}

.stage-todo {
  border-color: #d1d5db;
  background: #f8fafc;
}
</style>
