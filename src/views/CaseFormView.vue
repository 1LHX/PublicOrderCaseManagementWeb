<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { createCaseApi, getCaseDetailApi, updateCaseApi } from '@/api/cases'
import { listDepartmentsApi } from '@/api/departments'
import { getCaseTypesApi } from '@/api/dictionaries'
import { startCaseWorkflowApi } from '@/api/workflows'
import { DEPARTMENT_OPTIONS as DEFAULT_DEPARTMENT_OPTIONS } from '@/constants/domainOptions'

const route = useRoute()
const router = useRouter()

const loading = ref(false)
const saving = ref(false)
const errorMessage = ref('')
const successMessage = ref('')
const caseTypes = ref([])
const departmentRows = ref([])
const caseDetail = ref(null)

const departmentOptions = computed(() => {
  if (departmentRows.value.length) {
    return departmentRows.value.filter((item) => item.isActive !== false)
  }
  return DEFAULT_DEPARTMENT_OPTIONS
})

const editingId = computed(() => route.params.id)
const isEditMode = computed(() => Boolean(editingId.value))
const pageTitle = computed(() => (isEditMode.value ? '编辑案件' : '新建案件'))

const form = reactive({
  caseNumber: '',
  title: '',
  typeCode: '',
  departmentId: '1',
  reporterName: '',
  reporterContact: '',
  incidentTime: '',
  incidentLocation: '',
  briefDescription: '',
  deadlineTime: '',
})

function toInputDateTime(value) {
  if (!value) {
    return ''
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day}T${hour}:${minute}`
}

function toApiDateTime(value) {
  if (!value) {
    return undefined
  }
  return value.length === 16 ? `${value}:00` : value
}

async function fetchCaseTypes() {
  try {
    const data = await getCaseTypesApi()
    caseTypes.value = Array.isArray(data) ? data : []
  } catch {
    caseTypes.value = []
  }
}

async function fetchDepartments() {
  try {
    const data = await listDepartmentsApi({ isActive: true })
    const rows = Array.isArray(data) ? data : []
    departmentRows.value = rows
    if (!form.departmentId && rows.length) {
      form.departmentId = String(rows[0].id)
    }
  } catch {
    departmentRows.value = []
  }
}

async function fetchCaseDetail() {
  if (!isEditMode.value) {
    return
  }

  loading.value = true
  errorMessage.value = ''
  try {
    const data = await getCaseDetailApi(editingId.value)
    form.caseNumber = data?.caseNumber || ''
    form.title = data?.title || ''
    form.typeCode = data?.typeCode || ''
    form.departmentId = data?.departmentId ? String(data.departmentId) : '1'
    form.reporterName = data?.reporterName || ''
    form.reporterContact = data?.reporterContact || ''
    form.incidentTime = toInputDateTime(data?.incidentTime)
    form.incidentLocation = data?.incidentLocation || ''
    form.briefDescription = data?.briefDescription || ''
    form.deadlineTime = toInputDateTime(data?.deadlineTime)
    caseDetail.value = data
  } catch (error) {
    errorMessage.value = error.message || '案件详情加载失败。'
  } finally {
    loading.value = false
  }
}

function buildPayload() {
  return {
    caseNumber: form.caseNumber.trim() || undefined,
    title: form.title.trim(),
    typeCode: form.typeCode,
    departmentId: Number(form.departmentId),
    reporterName: form.reporterName.trim() || undefined,
    reporterContact: form.reporterContact.trim() || undefined,
    incidentTime: toApiDateTime(form.incidentTime),
    incidentLocation: form.incidentLocation.trim() || undefined,
    briefDescription: form.briefDescription.trim() || undefined,
    deadlineTime: toApiDateTime(form.deadlineTime),
  }
}

async function handleSubmit() {
  errorMessage.value = ''
  successMessage.value = ''

  if (!form.title.trim()) {
    errorMessage.value = '请输入案件标题。'
    return
  }

  if (!form.typeCode) {
    errorMessage.value = '请选择案件类型。'
    return
  }

  if (!form.departmentId) {
    errorMessage.value = '请选择承办部门。'
    return
  }

  if (!isEditMode.value && !form.caseNumber.trim()) {
    errorMessage.value = '请输入案件编号。'
    return
  }

  saving.value = true
  try {
    const payload = buildPayload()
    if (isEditMode.value) {
      delete payload.caseNumber
      await updateCaseApi(editingId.value, payload)
      successMessage.value = '保存成功，正在返回案件台账...'
      setTimeout(() => {
        router.replace('/cases')
      }, 500)
    } else {
      const createdCase = await createCaseApi(payload)
      const createdCaseId = createdCase?.id || createdCase?.caseId
      if (createdCaseId) {
        try {
          await startCaseWorkflowApi(createdCaseId, 'ACCEPTANCE_REVIEW', {
            comment: '案件登记后自动发起受案审查',
          })
        } catch {
          // Keep case creation successful even if auto-start fails; user can retry on process page.
        }
      }
      successMessage.value = '保存成功，正在进入受案审批...'
      setTimeout(() => {
        if (createdCaseId) {
          router.replace({ name: 'process', query: { caseId: String(createdCaseId), stage: 'ACCEPTANCE_REVIEW', from: 'create' } })
        } else {
          router.replace('/cases')
        }
      }, 500)
    }
  } catch (error) {
    if (error.status === 403) {
      if (caseDetail.value?.status === 'REGISTERED') {
        errorMessage.value = '只有创建人可以在受理前修改案件。'
      } else if (['ACCEPTED', 'INVESTIGATING'].includes(caseDetail.value?.status)) {
        errorMessage.value = '只有指定办理民警可以在受理后修改案件。'
      } else {
        errorMessage.value = '当前状态不允许修改案件。'
      }
    } else {
      errorMessage.value = error.message || '保存失败。'
    }
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  await Promise.all([fetchCaseTypes(), fetchDepartments()])
  await fetchCaseDetail()
})
</script>

<template>
  <section>
    <h2>{{ pageTitle }}</h2>

    <div class="card">
      <div v-if="loading">加载中...</div>
      <template v-else>
        <div class="form-row">
          <div>
            <label>案件编号 {{ isEditMode ? '' : '*' }}</label>
            <input
              v-model.trim="form.caseNumber"
              class="input"
              placeholder="例如 PO-2026-0099"
              :readonly="isEditMode"
            />
          </div>
          <div>
            <label>案件标题 *</label>
            <input v-model.trim="form.title" class="input" placeholder="请输入案件标题" />
          </div>
          <div>
            <label>案件类型 *</label>
            <select v-model="form.typeCode" class="select">
              <option value="">请选择案件类型</option>
              <option v-for="item in caseTypes" :key="item.code || item.typeCode" :value="item.code || item.typeCode">
                {{ item.code || item.typeCode }} / {{ item.name || item.typeName }}
              </option>
            </select>
          </div>
          <div>
            <label>承办部门 *</label>
            <select v-model="form.departmentId" class="select">
              <option v-for="item in departmentOptions" :key="item.id" :value="String(item.id)">
                {{ item.id }} / {{ item.name }}
              </option>
            </select>
          </div>
        </div>

        <div class="form-row" style="margin-top: 10px;">
          <div>
            <label>举报人</label>
            <input v-model.trim="form.reporterName" class="input" placeholder="请输入举报人姓名" />
          </div>
          <div>
            <label>联系方式</label>
            <input v-model.trim="form.reporterContact" class="input" placeholder="请输入联系方式" />
          </div>
          <div>
            <label>事发时间</label>
            <input v-model="form.incidentTime" class="input" type="datetime-local" />
          </div>
          <div>
            <label>办理期限</label>
            <input v-model="form.deadlineTime" class="input" type="datetime-local" />
          </div>
        </div>

        <div style="margin-top: 10px;">
          <label>事发地点</label>
          <input v-model.trim="form.incidentLocation" class="input" placeholder="请输入事发地点" />
        </div>

        <div style="margin-top: 10px;">
          <label>简要案情</label>
          <textarea v-model.trim="form.briefDescription" class="textarea" placeholder="请输入简要案情" />
        </div>

        <p v-if="errorMessage" class="error-text" style="margin-top: 8px;">{{ errorMessage }}</p>
        <p v-if="successMessage" style="margin-top: 8px; color: var(--ok);">{{ successMessage }}</p>

        <div style="display: flex; gap: 8px; margin-top: 12px;">
          <button class="btn btn-primary" type="button" :disabled="saving" @click="handleSubmit">
            {{ saving ? '保存中...' : '保存' }}
          </button>
          <button class="btn btn-secondary" type="button" :disabled="saving" @click="router.push('/cases')">返回</button>
        </div>
      </template>
    </div>
  </section>
</template>

