<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  addCaseEvidenceApi,
  deleteCaseEvidenceApi,
  getCaseDetailApi,
  listCaseEvidencesApi,
  updateCaseEvidenceApi,
} from '@/api/cases'
import { listCaseWorkflowsApi, startCaseWorkflowApi } from '@/api/workflows'
import { formatDateTime } from '@/utils/format'
import { useAuthStore } from '@/store/auth'
import { getUserRoleKey, hasPermission } from '@/utils/permissions'
import { getMainStageLabel, resolveMainStage } from '@/utils/caseStateMachine'

const EVIDENCE_PAGE_TITLES = {
  FILING_REVIEW: '立案初查证据',
  INVESTIGATION: '调查取证',
  LEGAL_REVIEW: '法制审核证据',
  DECISION: '裁决证据',
  EXECUTION: '执行证据',
  ARCHIVE: '归档材料',
}

const route = useRoute()
const authStore = useAuthStore()
const canUploadEvidence = computed(() => hasPermission(authStore.user, 'evidenceUpload'))
const canEditEvidence = computed(() => hasPermission(authStore.user, 'evidenceEdit'))
const canDeleteEvidence = computed(() => hasPermission(authStore.user, 'evidenceDelete'))
const canStartWorkflow = computed(() => hasPermission(authStore.user, 'workflowStart'))

const selectedCaseId = computed(() => String(route.query.caseId || '').trim())
const selectedCase = ref(null)
const remark = ref('')
const evidences = ref([])
const workflowInstances = ref([])
const loading = ref(false)
const submitting = ref(false)
const evidenceSubmitting = ref(false)
const reviewSubmitting = ref(false)
const message = ref('')
const errorMessage = ref('')
const editingEvidenceId = ref('')
const filters = reactive({
  keyword: '',
  fileType: '',
  uploader: '',
  startTime: '',
  endTime: '',
})
const evidenceEditForm = reactive({
  fileName: '',
  filePath: '',
  fileType: '',
  fileSize: '',
  description: '',
})

function bytesToSize(bytes) {
  if (!bytes) {
    return '0 B'
  }
  const units = ['B', 'KB', 'MB', 'GB']
  const level = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const amount = bytes / 1024 ** level
  return `${amount.toFixed(1)} ${units[level]}`
}

const selectedCaseStatus = computed(() => String(selectedCase.value?.status || '').toUpperCase())
const selectedMainStageKey = computed(() => resolveMainStage(selectedCase.value, workflowInstances.value))
const selectedMainStageLabel = computed(() => getMainStageLabel(selectedMainStageKey.value))
const canManageEvidenceByState = computed(() => selectedCaseStatus.value !== 'ARCHIVED' || getUserRoleKey(authStore.user) === 'ADMIN')
const routeStageKey = computed(() => String(route.query.stage || '').trim().toUpperCase())
const effectiveStageKey = computed(() => routeStageKey.value || selectedMainStageKey.value)
const pageTitle = computed(() => EVIDENCE_PAGE_TITLES[effectiveStageKey.value] || '证据管理')
const hasActiveLegalReviewWorkflow = computed(() =>
  workflowInstances.value.some((item) => {
    const flowType = String(item?.flowType || '').trim().toUpperCase()
    const status = String(item?.status || item?.instanceStatus || '').trim().toUpperCase()
    return flowType === 'LEGAL_AUDIT_REVIEW' && ['PENDING', 'RUNNING', 'IN_PROGRESS'].includes(status)
  })
)
const canRequestLegalReview = computed(() =>
  canStartWorkflow.value &&
  getUserRoleKey(authStore.user) === 'OFFICER' &&
  effectiveStageKey.value === 'INVESTIGATION' &&
  !hasActiveLegalReviewWorkflow.value
)

const filteredEvidences = computed(() => {
  const keyword = filters.keyword.trim().toLowerCase()
  const fileTypeKeyword = filters.fileType.trim().toLowerCase()
  const uploaderKeyword = filters.uploader.trim().toLowerCase()
  const start = filters.startTime ? new Date(filters.startTime).getTime() : null
  const end = filters.endTime ? new Date(filters.endTime).getTime() : null

  return evidences.value.filter((item) => {
    const fileName = String(item.fileName || '').toLowerCase()
    const filePath = String(item.filePath || '').toLowerCase()
    const fileType = String(item.fileType || '').toLowerCase()
    const description = String(item.description || item.note || '').toLowerCase()
    const uploader = String(item.createdBy || item.uploaderName || '').toLowerCase()
    const uploadedAt = item.createdAt || item.uploadedAt
    const uploadedTime = uploadedAt ? new Date(uploadedAt).getTime() : null

    const keywordMatch = !keyword || [fileName, filePath, description].some((value) => value.includes(keyword))
    const fileTypeMatch = !fileTypeKeyword || fileType.includes(fileTypeKeyword)
    const uploaderMatch = !uploaderKeyword || uploader.includes(uploaderKeyword)
    const startMatch = start === null || uploadedTime === null || uploadedTime >= start
    const endMatch = end === null || uploadedTime === null || uploadedTime <= end
    return keywordMatch && fileTypeMatch && uploaderMatch && startMatch && endMatch
  })
})

async function fetchCaseSummary() {
  if (!selectedCaseId.value) {
    selectedCase.value = null
    return
  }
  try {
    selectedCase.value = await getCaseDetailApi(selectedCaseId.value)
  } catch {
    selectedCase.value = null
  }
}

async function fetchWorkflowInstances() {
  if (!selectedCaseId.value) {
    workflowInstances.value = []
    return
  }
  try {
    const data = await listCaseWorkflowsApi(selectedCaseId.value)
    workflowInstances.value = Array.isArray(data) ? data : []
  } catch {
    workflowInstances.value = []
  }
}

async function fetchEvidences() {
  if (!selectedCaseId.value) {
    evidences.value = []
    errorMessage.value = '缺少案件编号，请从案件查看页进入本案证据。'
    return
  }

  loading.value = true
  errorMessage.value = ''
  try {
    const data = await listCaseEvidencesApi(selectedCaseId.value)
    evidences.value = Array.isArray(data) ? data : []
  } catch (error) {
    evidences.value = []
    errorMessage.value = error.message || '证据列表加载失败。'
  } finally {
    loading.value = false
  }
}

function resetEvidenceEditor() {
  editingEvidenceId.value = ''
  evidenceEditForm.fileName = ''
  evidenceEditForm.filePath = ''
  evidenceEditForm.fileType = ''
  evidenceEditForm.fileSize = ''
  evidenceEditForm.description = ''
}

function startEditEvidence(item) {
  if (!canEditEvidence.value) {
    errorMessage.value = '当前角色无证据编辑权限。'
    return
  }
  if (!canManageEvidenceByState.value) {
    errorMessage.value = '当前案件状态不可编辑证据。'
    return
  }

  editingEvidenceId.value = String(item.id)
  evidenceEditForm.fileName = item.fileName || ''
  evidenceEditForm.filePath = item.filePath || ''
  evidenceEditForm.fileType = item.fileType || ''
  evidenceEditForm.fileSize = item.fileSize !== undefined && item.fileSize !== null ? String(item.fileSize) : ''
  evidenceEditForm.description = item.description || item.note || ''
  message.value = ''
  errorMessage.value = ''
}

async function saveEvidenceEdit() {
  if (!editingEvidenceId.value) {
    return
  }
  if (!canEditEvidence.value) {
    errorMessage.value = '当前角色无证据编辑权限。'
    return
  }
  if (!canManageEvidenceByState.value) {
    errorMessage.value = '当前案件状态不可编辑证据。'
    return
  }

  evidenceSubmitting.value = true
  message.value = ''
  errorMessage.value = ''
  try {
    await updateCaseEvidenceApi(selectedCaseId.value, editingEvidenceId.value, {
      fileName: evidenceEditForm.fileName.trim(),
      filePath: evidenceEditForm.filePath.trim(),
      fileType: evidenceEditForm.fileType.trim() || undefined,
      fileSize: evidenceEditForm.fileSize === '' ? undefined : Number(evidenceEditForm.fileSize),
      description: evidenceEditForm.description.trim() || undefined,
    })
    await fetchEvidences()
    resetEvidenceEditor()
    message.value = '证据修改成功。'
  } catch (error) {
    errorMessage.value = error.message || '证据修改失败。'
  } finally {
    evidenceSubmitting.value = false
  }
}

async function handleDeleteEvidence(item) {
  if (!canDeleteEvidence.value) {
    errorMessage.value = '当前角色无证据删除权限。'
    return
  }
  if (!canManageEvidenceByState.value) {
    errorMessage.value = '当前案件状态不可删除证据。'
    return
  }
  if (!window.confirm(`确认删除证据「${item.fileName || item.id}」吗？此操作不可恢复。`)) {
    return
  }

  evidenceSubmitting.value = true
  message.value = ''
  errorMessage.value = ''
  try {
    await deleteCaseEvidenceApi(selectedCaseId.value, item.id)
    if (String(editingEvidenceId.value) === String(item.id)) {
      resetEvidenceEditor()
    }
    await fetchEvidences()
    message.value = '证据删除成功。'
  } catch (error) {
    errorMessage.value = error.message || '证据删除失败。'
  } finally {
    evidenceSubmitting.value = false
  }
}

async function handleUpload(event) {
  message.value = ''
  errorMessage.value = ''
  if (!canUploadEvidence.value) {
    errorMessage.value = '当前角色无证据上传权限。'
    return
  }
  if (!selectedCaseId.value) {
    errorMessage.value = '请先选择案件。'
    return
  }

  const files = Array.from(event.target.files || [])
  if (files.length === 0) {
    return
  }

  submitting.value = true
  try {
    for (const file of files) {
      await addCaseEvidenceApi(selectedCaseId.value, {
        fileName: file.name,
        filePath: `uploads/${selectedCase.value?.caseNumber || selectedCaseId.value}/${file.name}`,
        fileType: file.type || undefined,
        fileSize: file.size || undefined,
        description: remark.value || undefined,
      })
    }
    message.value = '证据上传成功。'
    remark.value = ''
    event.target.value = ''
    await fetchEvidences()
  } catch (error) {
    errorMessage.value = error.message || '证据上传失败。'
  } finally {
    submitting.value = false
  }
}

async function handleRequestLegalReview() {
  if (!selectedCaseId.value || !canRequestLegalReview.value) {
    return
  }
  reviewSubmitting.value = true
  message.value = ''
  errorMessage.value = ''
  try {
    await startCaseWorkflowApi(selectedCaseId.value, 'LEGAL_AUDIT_REVIEW', {
      comment: '调查取证完成，申请法制审核',
    })
    await Promise.all([fetchCaseSummary(), fetchWorkflowInstances()])
    message.value = '已提交法制审核请求。'
  } catch (error) {
    errorMessage.value = error.message || '法制审核请求失败。'
  } finally {
    reviewSubmitting.value = false
  }
}

watch(selectedCaseId, async () => {
  resetEvidenceEditor()
  await Promise.all([fetchCaseSummary(), fetchWorkflowInstances()])
  await fetchEvidences()
})

onMounted(async () => {
  try {
    await Promise.all([fetchCaseSummary(), fetchWorkflowInstances()])
    await fetchEvidences()
  } catch (error) {
    errorMessage.value = error.message || '初始化失败。'
  }
})
</script>

<template>
  <section>
    <h2>{{ pageTitle }}</h2>
    <div class="card">
      <div class="form-row">
        <div>
          <label>案件</label>
          <div class="input" style="display: flex; align-items: center; min-height: 38px;">
            {{ selectedCase?.caseNumber || selectedCaseId || '--' }} - {{ selectedCase?.title || '本案证据' }}
          </div>
        </div>
        <template v-if="canUploadEvidence">
          <div style="grid-column: span 2;">
            <label>说明</label>
            <input v-model.trim="remark" class="input" placeholder="请输入证据说明" />
          </div>
          <div style="display: flex; align-items: flex-end; gap: 8px;">
            <input type="file" multiple :disabled="submitting" @change="handleUpload" />
            <button class="btn btn-secondary" type="button" :disabled="loading" @click="fetchEvidences">刷新</button>
          </div>
        </template>
        <div v-else style="grid-column: span 3; display: flex; align-items: flex-end; gap: 8px;">
          <button class="btn btn-secondary" type="button" :disabled="loading" @click="fetchEvidences">刷新</button>
          <span class="helper-text">当前角色仅可查看证据，不能上传。</span>
        </div>
      </div>
      <p class="helper-text" style="margin-top: 8px;">当前主状态：{{ selectedMainStageLabel }}</p>
      <div v-if="canRequestLegalReview || hasActiveLegalReviewWorkflow" style="margin-top: 8px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
        <button class="btn btn-primary" type="button" :disabled="reviewSubmitting || !canRequestLegalReview" @click="handleRequestLegalReview">
          {{ reviewSubmitting ? '提交中...' : '请求法制审核' }}
        </button>
        <span v-if="hasActiveLegalReviewWorkflow" class="helper-text">法制审核流程已在进行中，无需重复发起。</span>
      </div>
      <p v-if="message" style="margin-top: 8px; color: var(--ok);">{{ message }}</p>
      <p v-if="errorMessage" class="error-text" style="margin-top: 6px;">{{ errorMessage }}</p>
    </div>

    <div class="card" style="margin-top: 14px;">
      <div class="form-row">
        <div>
          <label>关键词</label>
          <input v-model.trim="filters.keyword" class="input" placeholder="文件名 / 路径 / 说明" />
        </div>
        <div>
          <label>类型</label>
          <input v-model.trim="filters.fileType" class="input" placeholder="如 image、pdf" />
        </div>
        <div>
          <label>上传人</label>
          <input v-model.trim="filters.uploader" class="input" placeholder="上传人" />
        </div>
        <div>
          <label>开始时间</label>
          <input v-model="filters.startTime" class="input" type="datetime-local" />
        </div>
        <div>
          <label>结束时间</label>
          <input v-model="filters.endTime" class="input" type="datetime-local" />
        </div>
        <div style="display: flex; align-items: flex-end; gap: 8px;">
          <button class="btn btn-secondary" type="button" @click="fetchEvidences">查询</button>
          <button class="btn btn-secondary" type="button" :disabled="loading" @click="fetchEvidences">刷新</button>
        </div>
      </div>
    </div>

    <div v-if="editingEvidenceId" class="card" style="margin-top: 14px; background: #f8fafc;">
      <h3>编辑证据</h3>
      <div class="form-row">
        <div>
          <label>文件名</label>
          <input v-model.trim="evidenceEditForm.fileName" class="input" placeholder="请输入文件名" />
        </div>
        <div>
          <label>文件路径</label>
          <input v-model.trim="evidenceEditForm.filePath" class="input" placeholder="请输入文件路径" />
        </div>
        <div>
          <label>文件类型</label>
          <input v-model.trim="evidenceEditForm.fileType" class="input" placeholder="如 image/png" />
        </div>
        <div>
          <label>文件大小</label>
          <input v-model.trim="evidenceEditForm.fileSize" class="input" type="number" min="0" placeholder="可选" />
        </div>
        <div style="grid-column: span 3;">
          <label>说明</label>
          <input v-model.trim="evidenceEditForm.description" class="input" placeholder="证据说明（可选）" />
        </div>
        <div style="display: flex; gap: 8px; align-items: flex-end;">
          <button class="btn btn-primary" type="button" :disabled="evidenceSubmitting || !evidenceEditForm.fileName || !evidenceEditForm.filePath" @click="saveEvidenceEdit">保存修改</button>
          <button class="btn btn-secondary" type="button" :disabled="evidenceSubmitting" @click="resetEvidenceEditor">取消</button>
        </div>
      </div>
    </div>

    <div class="card" style="margin-top: 14px;">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>案件编号</th>
              <th>文件名</th>
              <th>类型</th>
              <th>大小</th>
              <th>上传人</th>
              <th>上传时间</th>
              <th>说明</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td colspan="8">加载中...</td>
            </tr>
            <tr v-else-if="filteredEvidences.length === 0">
              <td colspan="8">暂无证据数据。</td>
            </tr>
            <tr v-for="item in filteredEvidences" :key="item.id">
              <td>{{ selectedCase?.caseNumber || '--' }}</td>
              <td>{{ item.fileName }}</td>
              <td>{{ item.fileType || '--' }}</td>
              <td>{{ bytesToSize(item.fileSize) }}</td>
              <td>{{ item.createdBy || item.uploaderName || '--' }}</td>
              <td>{{ formatDateTime(item.createdAt || item.uploadedAt) }}</td>
              <td>{{ item.description || item.note || '--' }}</td>
              <td>
                <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                  <button class="btn btn-secondary" type="button" :disabled="evidenceSubmitting || !canEditEvidence || !canManageEvidenceByState" @click="startEditEvidence(item)">编辑</button>
                  <button class="btn btn-danger" type="button" :disabled="evidenceSubmitting || !canDeleteEvidence || !canManageEvidenceByState" @click="handleDeleteEvidence(item)">删除</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

