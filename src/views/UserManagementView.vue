<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { deleteUserApi, deleteUsersApi, listUsersApi } from '@/api/users'
import { listDepartmentsApi } from '@/api/departments'
import { listRolesApi } from '@/api/roles'
import {
  DEPARTMENT_OPTIONS as DEFAULT_DEPARTMENT_OPTIONS,
  ROLE_OPTIONS as DEFAULT_ROLE_OPTIONS,
} from '@/constants/domainOptions'
import { useAuthStore } from '@/store/auth'
import { formatDateTime } from '@/utils/format'
import { hasPermission } from '@/utils/permissions'

const authStore = useAuthStore()
const router = useRouter()
const canViewUsers = computed(() => hasPermission(authStore.user, 'menuUsers'))
const canDeleteUser = computed(() => hasPermission(authStore.user, 'userManagementWrite'))

const filters = reactive({
  name: '',
  role: '',
  departmentId: '',
  isActive: '',
})

const rows = ref([])
const total = ref(0)
const page = ref(1)
const size = ref(10)
const loading = ref(false)
const errorMessage = ref('')
const roleRows = ref([])
const departmentRows = ref([])
const selectedUserIds = ref([])

const fallbackRoleRows = DEFAULT_ROLE_OPTIONS.map((item, index) => ({
  code: item.code,
  name: item.label,
  sortOrder: index,
  isActive: true,
}))

const fallbackDepartmentRows = DEFAULT_DEPARTMENT_OPTIONS.map((item) => ({
  id: item.id,
  name: item.name,
  isActive: true,
}))

const roleOptions = computed(() => {
  const source = roleRows.value.length ? roleRows.value : fallbackRoleRows
  return [...source].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
})

const activeRoleOptions = computed(() => roleOptions.value.filter((item) => item.isActive !== false))

const departmentOptions = computed(() => {
  const source = departmentRows.value.length ? departmentRows.value : fallbackDepartmentRows
  return source
})

const selectedUserIdSet = computed(() => new Set(selectedUserIds.value))
const selectedUserCount = computed(() => selectedUserIds.value.length)
const allUsersSelected = computed(() => rows.value.length > 0 && rows.value.every((item) => selectedUserIdSet.value.has(item.id)))
const userTableColspan = computed(() => (canDeleteUser.value ? 9 : 8))

function getRoleLabel(code) {
  return roleOptions.value.find((item) => item.code === code)?.name || code || '--'
}

function getDepartmentLabel(id) {
  const matched = departmentOptions.value.find((item) => String(item.id) === String(id))
  return matched ? `${matched.id} / ${matched.name}` : '--'
}

function clearUserSelection() {
  selectedUserIds.value = []
}

function isUserSelected(id) {
  return selectedUserIdSet.value.has(id)
}

function toggleUserSelection(id, checked) {
  const nextIds = new Set(selectedUserIds.value)
  if (checked) {
    nextIds.add(id)
  } else {
    nextIds.delete(id)
  }
  selectedUserIds.value = [...nextIds]
}

function toggleAllUsers(checked) {
  selectedUserIds.value = checked ? rows.value.map((item) => item.id) : []
}

async function fetchRoles() {
  try {
    const response = await listRolesApi()
    roleRows.value = Array.isArray(response) ? response : []
  } catch {
    roleRows.value = []
  }
}

async function fetchDepartments() {
  try {
    const response = await listDepartmentsApi()
    departmentRows.value = Array.isArray(response) ? response : []
  } catch {
    departmentRows.value = []
  }
}

async function fetchUsers() {
  if (!canViewUsers.value) {
    rows.value = []
    total.value = 0
    errorMessage.value = '当前角色无用户管理页面访问权限。'
    return
  }

  loading.value = true
  errorMessage.value = ''
  clearUserSelection()
  try {
    const params = {
      page: page.value,
      size: size.value,
      name: filters.name || undefined,
      role: filters.role || undefined,
      departmentId: filters.departmentId ? Number(filters.departmentId) : undefined,
      isActive: filters.isActive === '' ? undefined : filters.isActive === 'true',
    }
    const response = await listUsersApi(params)
    rows.value = response?.items || []
    total.value = response?.total || 0
  } catch (error) {
    errorMessage.value = error.message || '用户列表加载失败。'
  } finally {
    loading.value = false
  }
}

async function deleteUser(item) {
  if (!window.confirm('确认删除该用户吗？')) {
    return
  }

  try {
    await deleteUserApi(item.id)
    window.alert('User deleted successfully')
    clearUserSelection()
    await fetchUsers()
  } catch (error) {
    errorMessage.value = error.message || '用户删除失败。'
    window.alert(errorMessage.value)
  }
}

async function deleteSelectedUsers() {
  const ids = [...new Set(selectedUserIds.value)]
  if (!ids.length) {
    window.alert('请先选择要删除的数据')
    return
  }

  if (!window.confirm(`确认删除已选 ${ids.length} 条记录？`)) {
    return
  }

  try {
    await deleteUsersApi(ids)
    window.alert('Users deleted successfully')
    clearUserSelection()
    await fetchUsers()
  } catch (error) {
    errorMessage.value = error.message || '用户批量删除失败。'
    window.alert(errorMessage.value)
  }
}

function handleSearch() {
  page.value = 1
  fetchUsers()
}

function prevPage() {
  if (page.value <= 1) {
    return
  }
  page.value -= 1
  fetchUsers()
}

function nextPage() {
  const maxPage = Math.max(1, Math.ceil(total.value / size.value))
  if (page.value >= maxPage) {
    return
  }
  page.value += 1
  fetchUsers()
}

async function openProfile(item) {
  await router.push({
    name: 'profile',
    query: {
      userId: String(item?.id || ''),
      from: 'users',
    },
  })
}

onMounted(async () => {
  await Promise.all([fetchRoles(), fetchDepartments(), fetchUsers()])
})
</script>

<template>
  <section>
    <h2>用户管理</h2>

    <div class="card">
      <p class="helper-text">可查看全部用户；点击“个人信息”可进入该用户详情页面。</p>
      <div class="form-row">
        <div>
          <label>用户名</label>
          <input v-model.trim="filters.name" class="input" placeholder="请输入用户名" />
        </div>
        <div>
          <label>角色</label>
          <select v-model="filters.role" class="select">
            <option value="">全部</option>
            <option v-for="item in roleOptions" :key="item.code" :value="item.code">
              {{ item.code }} / {{ item.name }}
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
          <label>状态</label>
          <select v-model="filters.isActive" class="select">
            <option value="">全部</option>
            <option value="true">启用</option>
            <option value="false">停用</option>
          </select>
        </div>
      </div>
      <div style="margin-top: 10px; display: flex; gap: 8px;">
        <button class="btn btn-primary" type="button" :disabled="!canViewUsers" @click="handleSearch">查询</button>
        <button class="btn btn-secondary" type="button" :disabled="!canViewUsers" @click="fetchUsers">刷新</button>
      </div>
      <p v-if="errorMessage" class="error-text" style="margin-top: 8px;">{{ errorMessage }}</p>
    </div>

    <div class="card" style="margin-top: 14px;">
      <div v-if="canDeleteUser" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 12px;">
        <span class="helper-text">已选择 {{ selectedUserCount }} 条</span>
        <button class="btn btn-danger" type="button" :disabled="selectedUserCount === 0" @click="deleteSelectedUsers">批量删除</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th v-if="canDeleteUser" style="width: 48px;">
                <input type="checkbox" :checked="allUsersSelected" @change="toggleAllUsers($event.target.checked)" />
              </th>
              <th>ID</th>
              <th>用户名</th>
              <th>角色</th>
              <th>部门</th>
              <th>状态</th>
              <th>最近登录</th>
              <th>创建时间</th>
              <th v-if="canViewUsers">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td :colspan="userTableColspan">加载中...</td>
            </tr>
            <tr v-else-if="rows.length === 0">
              <td :colspan="userTableColspan">暂无用户数据。</td>
            </tr>
            <tr v-for="item in rows" :key="item.id">
              <td v-if="canDeleteUser">
                <input type="checkbox" :checked="isUserSelected(item.id)" @change="toggleUserSelection(item.id, $event.target.checked)" />
              </td>
              <td>{{ item.id }}</td>
              <td>{{ item.name }}</td>
              <td>{{ item.roleName || getRoleLabel(item.role) }}</td>
              <td>{{ item.department || getDepartmentLabel(item.departmentId) }}</td>
              <td>
                <span :class="['badge', item.isActive ? 'badge-ok' : 'badge-warning']">
                  {{ item.isActive ? '启用' : '停用' }}
                </span>
              </td>
              <td>{{ formatDateTime(item.lastLogin) }}</td>
              <td>{{ formatDateTime(item.createdAt) }}</td>
              <td v-if="canViewUsers">
                <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                  <button class="btn btn-secondary" type="button" @click="openProfile(item)">个人信息</button>
                  <button v-if="canDeleteUser" class="btn btn-danger" type="button" @click="deleteUser(item)">删除</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style="display: flex; justify-content: space-between; margin-top: 10px;">
        <span class="helper-text">总数：{{ total }}</span>
        <div style="display: flex; gap: 8px; align-items: center;">
          <button class="btn btn-secondary" type="button" :disabled="!canViewUsers || page <= 1" @click="prevPage">上一页</button>
          <span>第 {{ page }} 页</span>
          <button class="btn btn-secondary" type="button" :disabled="!canViewUsers || page >= Math.max(1, Math.ceil(total / size))" @click="nextPage">下一页</button>
        </div>
      </div>
    </div>
  </section>
</template>

