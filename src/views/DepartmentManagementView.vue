<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import {
  createDepartmentApi,
  deleteDepartmentApi,
  getDepartmentApi,
  listDepartmentsApi,
  updateDepartmentApi,
  updateDepartmentStatusApi,
} from '@/api/departments'
import { useAuthStore } from '@/store/auth'
import { formatDateTime } from '@/utils/format'
import { hasPermission } from '@/utils/permissions'

const authStore = useAuthStore()
const canManageDepartments = computed(() => hasPermission(authStore.user, 'departmentManagement'))

const filters = reactive({
  name: '',
  isActive: '',
  parentId: '',
})

const rows = ref([])
const loading = ref(false)
const submitting = ref(false)
const errorMessage = ref('')
const mode = ref('create')

const form = reactive({
  id: '',
  name: '',
  parentId: '',
})

const parentOptions = computed(() =>
  rows.value
    .filter((item) => item.isActive !== false && String(item.id) !== String(form.id || ''))
    .map((item) => ({ id: item.id, name: item.name }))
)

function getDepartmentNameById(id) {
  if (!id) {
    return '--'
  }
  return rows.value.find((item) => String(item.id) === String(id))?.name || String(id)
}

function resetForm() {
  mode.value = 'create'
  form.id = ''
  form.name = ''
  form.parentId = ''
}

async function fetchDepartments() {
  if (!canManageDepartments.value) {
    rows.value = []
    errorMessage.value = '当前角色无部门管理权限。'
    return
  }

  loading.value = true
  errorMessage.value = ''
  try {
    const params = {
      name: filters.name.trim() || undefined,
      isActive: filters.isActive === '' ? undefined : filters.isActive === 'true',
      parentId: filters.parentId ? Number(filters.parentId) : undefined,
    }
    const response = await listDepartmentsApi(params)
    rows.value = Array.isArray(response) ? response : []
  } catch (error) {
    rows.value = []
    errorMessage.value = error.message || '部门列表加载失败。'
  } finally {
    loading.value = false
  }
}

async function startEdit(item) {
  if (!canManageDepartments.value) {
    errorMessage.value = '当前角色无此操作权限。'
    return
  }

  submitting.value = true
  errorMessage.value = ''
  try {
    const detail = await getDepartmentApi(item.id)
    mode.value = 'edit'
    form.id = String(detail?.id || item.id)
    form.name = detail?.name || item.name || ''
    form.parentId = detail?.parentId ? String(detail.parentId) : ''
  } catch (error) {
    errorMessage.value = error.message || '部门详情加载失败。'
  } finally {
    submitting.value = false
  }
}

async function submitDepartment() {
  if (!canManageDepartments.value) {
    errorMessage.value = '当前角色无此操作权限。'
    return
  }

  const name = form.name.trim()
  if (!name) {
    errorMessage.value = '部门名称不能为空。'
    return
  }
  if (mode.value === 'edit' && form.parentId && String(form.parentId) === String(form.id)) {
    errorMessage.value = '上级部门不能选择当前部门。'
    return
  }

  submitting.value = true
  errorMessage.value = ''
  try {
    const payload = {
      name,
      parentId: form.parentId ? Number(form.parentId) : undefined,
    }
    if (mode.value === 'edit') {
      await updateDepartmentApi(form.id, payload)
    } else {
      await createDepartmentApi(payload)
    }

    resetForm()
    await fetchDepartments()
  } catch (error) {
    errorMessage.value = error.message || (mode.value === 'edit' ? '部门更新失败。' : '部门创建失败。')
  } finally {
    submitting.value = false
  }
}

async function toggleStatus(item) {
  if (!canManageDepartments.value) {
    errorMessage.value = '当前角色无此操作权限。'
    return
  }

  const nextStatus = !item.isActive
  const ok = window.confirm(`确认将部门“${item.name}”${nextStatus ? '启用' : '停用'}吗？`)
  if (!ok) {
    return
  }

  submitting.value = true
  errorMessage.value = ''
  try {
    await updateDepartmentStatusApi(item.id, { isActive: nextStatus })
    await fetchDepartments()
  } catch (error) {
    errorMessage.value = error.message || '部门状态更新失败。'
  } finally {
    submitting.value = false
  }
}

async function removeDepartment(item) {
  if (!canManageDepartments.value) {
    errorMessage.value = '当前角色无此操作权限。'
    return
  }

  const ok = window.confirm(`确认删除部门“${item.name}”吗？该操作不可撤销。`)
  if (!ok) {
    return
  }

  submitting.value = true
  errorMessage.value = ''
  try {
    await deleteDepartmentApi(item.id)
    if (mode.value === 'edit' && String(form.id) === String(item.id)) {
      resetForm()
    }
    await fetchDepartments()
  } catch (error) {
    errorMessage.value = error.message || '部门删除失败。'
  } finally {
    submitting.value = false
  }
}

function handleSearch() {
  fetchDepartments()
}

onMounted(fetchDepartments)
</script>

<template>
  <section>
    <h2>部门管理</h2>

    <div class="card">
      <p class="helper-text">仅管理员可维护部门；是否可停用/删除由后端按“用户、案件、子部门引用关系”校验。</p>

      <div class="form-row">
        <div>
          <label>部门名称</label>
          <input v-model.trim="filters.name" class="input" placeholder="按名称筛选" />
        </div>
        <div>
          <label>状态</label>
          <select v-model="filters.isActive" class="select">
            <option value="">全部</option>
            <option value="true">启用</option>
            <option value="false">停用</option>
          </select>
        </div>
        <div>
          <label>上级部门</label>
          <select v-model="filters.parentId" class="select">
            <option value="">全部</option>
            <option v-for="item in rows" :key="item.id" :value="String(item.id)">
              {{ item.id }} / {{ item.name }}
            </option>
          </select>
        </div>
        <div style="display: flex; align-items: end; gap: 8px;">
          <button class="btn btn-primary" type="button" :disabled="!canManageDepartments" @click="handleSearch">查询</button>
          <button class="btn btn-secondary" type="button" :disabled="!canManageDepartments" @click="fetchDepartments">刷新</button>
        </div>
      </div>

      <div class="grid-2" style="margin-top: 14px;">
        <div>
          <label>部门名称 *</label>
          <input v-model.trim="form.name" class="input" placeholder="请输入部门名称" />
        </div>
        <div>
          <label>上级部门</label>
          <select v-model="form.parentId" class="select">
            <option value="">无</option>
            <option v-for="item in parentOptions" :key="item.id" :value="String(item.id)">
              {{ item.id }} / {{ item.name }}
            </option>
          </select>
        </div>
      </div>

      <div style="display: flex; gap: 8px; margin-top: 12px;">
        <button class="btn btn-primary" type="button" :disabled="!canManageDepartments || submitting" @click="submitDepartment">
          {{ submitting ? '提交中...' : mode === 'edit' ? '保存修改' : '创建部门' }}
        </button>
        <button class="btn btn-secondary" type="button" :disabled="!canManageDepartments || submitting" @click="resetForm">重置</button>
      </div>

      <p v-if="errorMessage" class="error-text" style="margin-top: 8px;">{{ errorMessage }}</p>
    </div>

    <div class="card" style="margin-top: 14px;">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>部门名称</th>
              <th>上级部门</th>
              <th>状态</th>
              <th>创建时间</th>
              <th>更新时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td colspan="7">加载中...</td>
            </tr>
            <tr v-else-if="rows.length === 0">
              <td colspan="7">暂无部门数据。</td>
            </tr>
            <tr v-for="item in rows" :key="item.id">
              <td>{{ item.id }}</td>
              <td>{{ item.name }}</td>
              <td>{{ getDepartmentNameById(item.parentId) }}</td>
              <td>
                <span :class="['badge', item.isActive ? 'badge-ok' : 'badge-warning']">
                  {{ item.isActive ? '启用' : '停用' }}
                </span>
              </td>
              <td>{{ formatDateTime(item.createdAt) }}</td>
              <td>{{ formatDateTime(item.updatedAt) }}</td>
              <td>
                <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                  <button class="btn btn-secondary" type="button" :disabled="!canManageDepartments" @click="startEdit(item)">编辑</button>
                  <button class="btn btn-secondary" type="button" :disabled="!canManageDepartments" @click="toggleStatus(item)">
                    {{ item.isActive ? '停用' : '启用' }}
                  </button>
                  <button class="btn btn-danger" type="button" :disabled="!canManageDepartments" @click="removeDepartment(item)">删除</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

