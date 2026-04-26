<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { deleteCaseApi, deleteCasesApi, listCasesApi, assignCaseApi } from '@/api/cases'
import { listDepartmentsApi } from '@/api/departments'
import { getCaseTypesApi } from '@/api/dictionaries'
import { listUsersApi } from '@/api/users'
import {
  CASE_STATUS_OPTIONS,
  DEPARTMENT_OPTIONS as DEFAULT_DEPARTMENT_OPTIONS,
} from '@/constants/domainOptions'
import { useAuthStore } from '@/store/auth'
import { formatDateTime } from '@/utils/format'
import { hasPermission, getUserRoleKey } from '@/utils/permissions'

const router = useRouter()
const authStore = useAuthStore()

const canCreateCase = computed(() => hasPermission(authStore.user, 'caseCreate'))
const canDeleteCase = computed(() => hasPermission(authStore.user, 'caseDelete') && getUserRoleKey(authStore.user) !== 'CHIEF')
const canAssignCase = computed(() => hasPermission(authStore.user, 'caseAssign') || hasPermission(authStore.user, 'processAssign'))

const filters = reactive({
  keyword: '',
  status: '',
  typeCode: '',
  departmentId: '',
  handlingOfficerId: '',
  isOverdue: '',
  startTime: '',
  endTime: '',
})

const rows = ref([])
const caseTypes = ref([])
const officerOptions = ref([])
const departmentRows = ref([])
const page = ref(1)
const size = ref(10)
const total = ref(0)
const loading = ref(false)
const errorMessage = ref('')
const selectedCaseIds = ref([])

const assigningCase = ref(null)
const selectedOfficerId = ref('')

const searchQuery = ref('')

const departmentOptions = computed(() => {
  if (departmentRows.value.length) {
    return departmentRows.value.filter((item) => item.isActive !== false)
  }
  return DEFAULT_DEPARTMENT_OPTIONS
})

const filteredOfficers = computed(() => {
  if (!searchQuery.value.trim()) return officerOptions.value
  const query = searchQuery.value.toLowerCase()
  return officerOptions.value.filter(o =>
    String(o.id).toLowerCase().includes(query) || o.name.toLowerCase().includes(query)
  )
})

const selectedCaseIdSet = computed(() => new Set(selectedCaseIds.value))
const selectedCaseCount = computed(() => selectedCaseIds.value.length)
const allCasesSelected = computed(() => rows.value.length > 0 && rows.value.every((item) => selectedCaseIdSet.value.has(item.id)))
const caseTableColspan = computed(() => (canDeleteCase.value ? 9 : 8))

function toApiDateTime(value) {
  if (!value) {
    return undefined
  }
  return value.length === 16 ? `${value}:00` : value
}

function normalizeCase(item) {
  return {
    id: item.id,
    caseNumber: item.caseNumber,
    title: item.title,
    typeName: item.typeName || item.caseTypeName || item.typeCode || '--',
    status: item.status || '--',
    officer: item.handlingOfficerName || item.officerName || '--',
    acceptanceTime: item.acceptanceTime || item.acceptedAt || item.createdAt,
    deadlineTime: item.deadlineTime,
    overdue: Boolean(item.isOverdue || item.overdue),
  }
}

function clearCaseSelection() {
  selectedCaseIds.value = []
}

function isCaseSelected(id) {
  return selectedCaseIdSet.value.has(id)
}

function toggleCaseSelection(id, checked) {
  const nextIds = new Set(selectedCaseIds.value)
  if (checked) {
    nextIds.add(id)
  } else {
    nextIds.delete(id)
  }
  selectedCaseIds.value = [...nextIds]
}

function toggleAllCases(checked) {
  selectedCaseIds.value = checked ? rows.value.map((item) => item.id) : []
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
    departmentRows.value = Array.isArray(data) ? data : []
  } catch {
    departmentRows.value = []
  }
}

async function fetchOfficerOptions() {
  try {
    const data = await listUsersApi({ page: 1, size: 200, role: 'police_officer', isActive: true })
    officerOptions.value = (data?.items || []).map((item) => ({ id: item.id, name: item.name }))
  } catch {
    officerOptions.value = []
  }
}

async function fetchCases() {
  loading.value = true
  errorMessage.value = ''
  clearCaseSelection()
  try {
    const params = {
      page: page.value,
      size: size.value,
      status: filters.status || undefined,
      typeCode: filters.typeCode || undefined,
      departmentId: filters.departmentId ? Number(filters.departmentId) : undefined,
      handlingOfficerId: filters.handlingOfficerId ? Number(filters.handlingOfficerId) : undefined,
      isOverdue: filters.isOverdue === '' ? undefined : filters.isOverdue === 'true',
      startTime: toApiDateTime(filters.startTime),
      endTime: toApiDateTime(filters.endTime),
    }

    const keyword = filters.keyword.trim()
    if (keyword) {
      if (/^[A-Za-z]{1,5}-?\d/.test(keyword)) {
        params.caseNumber = keyword
      } else {
        params.title = keyword
      }
    }

    const response = await listCasesApi(params)
    rows.value = (response?.items || []).map(normalizeCase)
    total.value = response?.total || 0
  } catch (error) {
    rows.value = []
    total.value = 0
    errorMessage.value = error.message || '案件列表加载失败。'
  } finally {
    loading.value = false
  }
}

async function deleteCase(item) {
  if (!window.confirm('确认删除该案件吗？')) {
    return
  }

  try {
    await deleteCaseApi(item.id)
    window.alert('Case deleted successfully')
    clearCaseSelection()
    await fetchCases()
  } catch (error) {
    errorMessage.value = error.message || '案件删除失败。'
    window.alert(errorMessage.value)
  }
}

async function deleteSelectedCases() {
  const ids = [...new Set(selectedCaseIds.value)]
  if (!ids.length) {
    window.alert('请先选择要删除的数据')
    return
  }

  if (!window.confirm(`确认删除已选 ${ids.length} 条记录？`)) {
    return
  }

  try {
    await deleteCasesApi(ids)
    window.alert('Cases deleted successfully')
    clearCaseSelection()
    await fetchCases()
  } catch (error) {
    errorMessage.value = error.message || '案件批量删除失败。'
    window.alert(errorMessage.value)
  }
}

function handleSearch() {
  page.value = 1
  fetchCases()
}

function prevPage() {
  if (page.value <= 1) {
    return
  }
  page.value -= 1
  fetchCases()
}

function nextPage() {
  const maxPage = Math.max(1, Math.ceil(total.value / size.value))
  if (page.value >= maxPage) {
    return
  }
  page.value += 1
  fetchCases()
}

function exportCsv() {
  const header = ['案件编号', '案件标题', '案件类型', '当前状态', '承办人', '办理期限']
  const lines = rows.value.map((item) => [
    item.caseNumber,
    item.title,
    item.typeName,
    item.status,
    item.officer,
    formatDateTime(item.deadlineTime),
  ])
  const csv = [header, ...lines].map((row) => row.map((cell) => `"${cell || ''}"`).join(',')).join('\n')

  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = '案件台账.csv'
  link.click()
  URL.revokeObjectURL(url)
}

function assignCase(item) {
  assigningCase.value = item
  selectedOfficerId.value = ''
  searchQuery.value = ''
}

async function confirmAssign() {
  if (!selectedOfficerId.value) {
    alert('请选择办理民警')
    return
  }
  try {
    await assignCaseApi(assigningCase.value.id, selectedOfficerId.value)
    alert('分配成功')
    assigningCase.value = null
    await fetchCases()
  } catch (error) {
    alert(error.message || '分配失败')
  }
}

onMounted(async () => {
  await Promise.all([fetchCaseTypes(), fetchOfficerOptions(), fetchDepartments()])
  await fetchCases()
})
</script>

<template>
  <section>
    <h2>案件管理</h2>
    <div v-if="canCreateCase" style="margin-bottom: 10px; display: flex; justify-content: flex-end;">
      <button class="btn btn-primary" type="button" @click="router.push('/cases/new')">新建案件</button>
    </div>

    <div class="card">
      <div class="form-row">
        <div>
          <label>关键词检索</label>
          <input v-model.trim="filters.keyword" class="input" placeholder="案件编号 / 标题" />
        </div>
        <div>
          <label>状态</label>
          <select v-model="filters.status" class="select">
            <option value="">全部</option>
            <option v-for="item in CASE_STATUS_OPTIONS" :key="item.code" :value="item.code">
              {{ item.code }} / {{ item.label }}
            </option>
          </select>
        </div>
        <div>
          <label>案件类型</label>
          <select v-model="filters.typeCode" class="select">
            <option value="">全部</option>
            <option v-for="item in caseTypes" :key="item.code || item.typeCode" :value="item.code || item.typeCode">
              {{ item.name || item.typeName || item.code || item.typeCode }}
            </option>
          </select>
        </div>
        <div>
          <label>部门</label>
          <select v-model="filters.departmentId" class="select">
            <option value="">全部</option>
            <option v-for="item in departmentOptions" :key="item.id" :value="String(item.id)">
              {{ item.id }} / {{ item.name }}
            </option>
          </select>
        </div>
        <div>
          <label>承办人</label>
          <select v-model="filters.handlingOfficerId" class="select">
            <option value="">全部</option>
            <option v-for="item in filteredOfficers" :key="item.id" :value="String(item.id)">
              {{ item.id }} / {{ item.name }}
            </option>
          </select>
        </div>
        <div>
          <label>是否逾期</label>
          <select v-model="filters.isOverdue" class="select">
            <option value="">全部</option>
            <option value="true">是</option>
            <option value="false">否</option>
          </select>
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
          <button class="btn btn-primary" type="button" @click="handleSearch">查询</button>
          <button class="btn btn-secondary" type="button" :disabled="loading" @click="fetchCases">刷新</button>
          <button class="btn btn-secondary" type="button" @click="exportCsv">导出 CSV</button>
        </div>
      </div>
      <p v-if="errorMessage" class="error-text" style="margin-top: 8px;">{{ errorMessage }}</p>
    </div>

    <div class="card" style="margin-top: 14px;">
      <div v-if="canDeleteCase" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 12px;">
        <span class="helper-text">已选择 {{ selectedCaseCount }} 条</span>
        <button class="btn btn-danger" type="button" :disabled="selectedCaseCount === 0" @click="deleteSelectedCases">批量删除</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th v-if="canDeleteCase" style="width: 48px;">
                <input type="checkbox" :checked="allCasesSelected" @change="toggleAllCases($event.target.checked)" />
              </th>
              <th>案件编号</th>
              <th>案件标题</th>
              <th>案件类型</th>
              <th>当前状态</th>
              <th>承办人</th>
              <th>受理时间</th>
              <th>办理期限</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td :colspan="caseTableColspan">加载中...</td>
            </tr>
            <tr v-else-if="rows.length === 0">
              <td :colspan="caseTableColspan">暂无数据。</td>
            </tr>
            <tr v-for="item in rows" :key="item.id">
              <td v-if="canDeleteCase">
                <input type="checkbox" :checked="isCaseSelected(item.id)" @change="toggleCaseSelection(item.id, $event.target.checked)" />
              </td>
              <td>{{ item.caseNumber }}</td>
              <td>{{ item.title }}</td>
              <td>{{ item.typeName }}</td>
              <td>{{ item.status }}</td>
              <td>{{ item.officer }}</td>
              <td>{{ formatDateTime(item.acceptanceTime) }}</td>
              <td>
                {{ formatDateTime(item.deadlineTime) }}
                <span v-if="item.overdue" class="badge badge-danger" style="margin-left: 6px;">超期</span>
              </td>
              <td>
                <button class="btn btn-secondary" type="button" @click="router.push(`/cases/${item.id}/view`)">查看</button>
                <button v-if="canAssignCase" class="btn btn-secondary" type="button" style="margin-left: 6px;" @click="assignCase(item)">分配</button>
                <button v-if="canDeleteCase" class="btn btn-danger" type="button" style="margin-left: 6px;" @click="deleteCase(item)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style="display: flex; justify-content: space-between; margin-top: 10px;">
        <span class="helper-text">总数：{{ total }}</span>
        <div style="display: flex; gap: 8px; align-items: center;">
          <button class="btn btn-secondary" type="button" @click="prevPage">上一页</button>
          <span>第 {{ page }} 页</span>
          <button class="btn btn-secondary" type="button" @click="nextPage">下一页</button>
        </div>
      </div>
    </div>

    <div v-if="assigningCase" class="modal" @click="assigningCase = null">
      <div class="modal-content" @click.stop>
        <h3>分配案件</h3>
        <p>案件：{{ assigningCase.title }}</p>
        <p v-if="selectedOfficerId">已选择：{{ officerOptions.find(o => o.id == selectedOfficerId)?.name }}</p>
        <label>搜索办理民警（ID或昵称）</label>
        <input v-model="searchQuery" class="input" placeholder="输入ID或昵称" />
        <div class="officer-list" style="max-height: 200px; overflow-y: auto; margin-top: 8px;">
          <div v-for="officer in filteredOfficers" :key="officer.id" class="officer-item" @click="selectedOfficerId = officer.id">
            {{ officer.id }} / {{ officer.name }}
          </div>
        </div>
        <div style="display: flex; gap: 8px; margin-top: 12px;">
          <button class="btn btn-primary" @click="confirmAssign">确认分配</button>
          <button class="btn btn-secondary" @click="assigningCase = null">取消</button>
        </div>
      </div>
    </div>
  </section>
</template>

