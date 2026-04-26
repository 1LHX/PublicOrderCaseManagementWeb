<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { loginApi } from '@/api/auth'
import {
  changeUserPasswordApi,
  getCurrentUserApi,
  listUsersApi,
  updateUserDepartmentApi,
  updateUserNameApi,
  updateUserRoleApi,
} from '@/api/users'
import { listDepartmentsApi } from '@/api/departments'
import { listRolesApi } from '@/api/roles'
import {
  DEPARTMENT_OPTIONS as DEFAULT_DEPARTMENT_OPTIONS,
  ROLE_OPTIONS as DEFAULT_ROLE_OPTIONS,
} from '@/constants/domainOptions'
import { useAuthStore } from '@/store/auth'
import { formatDateTime } from '@/utils/format'
import { getUserRoleKey, hasPermission } from '@/utils/permissions'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const canViewProfile = computed(() => hasPermission(authStore.user, 'profileAccess'))
const isAdmin = computed(() => getUserRoleKey(authStore.user) === 'ADMIN')
const targetUserId = computed(() => String(route.query.userId || '').trim())
const effectiveUserId = computed(() => {
  if (isAdmin.value && targetUserId.value) {
    return targetUserId.value
  }
  return String(authStore.currentUserId || authStore.user?.id || '').trim()
})
const isViewingSelf = computed(() => String(authStore.currentUserId || authStore.user?.id || '') === effectiveUserId.value)

const canEditAdvancedByAdmin = computed(() => isAdmin.value && !isViewingSelf.value)
const loading = ref(false)
const submitting = ref(false)
const errorMessage = ref('')
const successMessage = ref('')
const profile = ref(null)
const roleRows = ref([])
const departmentRows = ref([])

const profileForm = reactive({
  name: '',
  role: '',
  departmentId: '',
})

const passwordForm = reactive({
  currentPassword: '',
  password: '',
  confirmPassword: '',
})

function resetMessages() {
  errorMessage.value = ''
  successMessage.value = ''
}

function getCurrentLoginName() {
  return String(
    authStore.user?.name || authStore.user?.username || authStore.user?.loginName || authStore.user?.account || ''
  ).trim()
}

async function verifyCurrentAccountPassword() {
  const loginName = getCurrentLoginName()
  const currentPassword = String(passwordForm.currentPassword || '')

  if (!loginName) {
    throw new Error('未识别当前登录账号，请重新登录。')
  }

  if (!currentPassword) {
    throw new Error('请输入当前登录密码。')
  }

  await loginApi({ name: loginName, password: currentPassword })
}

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
  const source = roleRows.value.length > 0 ? roleRows.value : fallbackRoleRows
  return source.filter((item) => item.isActive !== false)
})

const departmentOptions = computed(() => {
  const source = departmentRows.value.length > 0 ? departmentRows.value : fallbackDepartmentRows
  return source.filter((item) => item.isActive !== false)
})

async function fetchRoleOptions() {
  try {
    const data = await listRolesApi()
    roleRows.value = Array.isArray(data) ? data : []
  } catch {
    roleRows.value = []
  }
}

async function fetchDepartmentOptions() {
  try {
    const data = await listDepartmentsApi()
    departmentRows.value = Array.isArray(data) ? data : []
  } catch {
    departmentRows.value = []
  }
}

async function fetchProfileById(userId) {
  const response = await listUsersApi({ page: 1, size: 500 })
  const list = Array.isArray(response?.items) ? response.items : []
  const found = list.find((item) => String(item.id) === String(userId))
  if (!found) {
    throw new Error('未找到指定用户信息。')
  }
  return found
}

async function fetchProfile() {
  if (!canViewProfile.value) {
    profile.value = null
    errorMessage.value = '当前角色无个人信息页面访问权限。'
    return
  }

  loading.value = true
  resetMessages()
  try {
    const response = canEditAdvancedByAdmin.value
      ? await fetchProfileById(effectiveUserId.value)
      : await getCurrentUserApi()

    profile.value = response || null
    profileForm.name = String(response?.name || '')
    profileForm.role = String(response?.role || '')
    profileForm.departmentId = String(response?.departmentId || '')
  } catch (error) {
    errorMessage.value = error.message || '个人信息加载失败。'
  } finally {
    loading.value = false
  }
}

async function handleRename() {
  const userId = effectiveUserId.value
  if (!userId) {
    errorMessage.value = '未识别当前登录用户。'
    return
  }

  const name = String(profileForm.name || '').trim()
  if (!name) {
    errorMessage.value = '用户名不能为空。'
    return
  }

  submitting.value = true
  resetMessages()
  try {
    await verifyCurrentAccountPassword()
    await updateUserNameApi(userId, { name })
    await authStore.fetchCurrentUser()
    await fetchProfile()
    passwordForm.currentPassword = ''
    successMessage.value = '用户名更新成功。'
  } catch (error) {
    errorMessage.value = error.message || '用户名更新失败。'
  } finally {
    submitting.value = false
  }
}

async function handlePasswordChange() {
  const userId = effectiveUserId.value
  if (!userId) {
    errorMessage.value = '未识别当前登录用户。'
    return
  }

  if (!passwordForm.password || !passwordForm.confirmPassword) {
    errorMessage.value = '新密码和确认密码不能为空。'
    return
  }
  if (passwordForm.password !== passwordForm.confirmPassword) {
    errorMessage.value = '两次输入的密码不一致。'
    return
  }

  submitting.value = true
  resetMessages()
  try {
    await verifyCurrentAccountPassword()
    await changeUserPasswordApi(userId, {
      password: passwordForm.password,
      confirmPassword: passwordForm.confirmPassword,
    })
    passwordForm.currentPassword = ''
    passwordForm.password = ''
    passwordForm.confirmPassword = ''
    successMessage.value = '密码更新成功。'
  } catch (error) {
    errorMessage.value = error.message || '密码更新失败。'
  } finally {
    submitting.value = false
  }
}

async function handleRoleChange() {
  if (!canEditAdvancedByAdmin.value || !effectiveUserId.value) {
    return
  }
  if (!profileForm.role) {
    errorMessage.value = '请选择角色。'
    return
  }

  submitting.value = true
  resetMessages()
  try {
    await verifyCurrentAccountPassword()
    await updateUserRoleApi(effectiveUserId.value, { role: profileForm.role })
    await fetchProfile()
    passwordForm.currentPassword = ''
    successMessage.value = '角色更新成功。'
  } catch (error) {
    errorMessage.value = error.message || '角色更新失败。'
  } finally {
    submitting.value = false
  }
}

async function handleDepartmentChange() {
  if (!canEditAdvancedByAdmin.value || !effectiveUserId.value) {
    return
  }
  const departmentId = Number(profileForm.departmentId)
  if (!departmentId) {
    errorMessage.value = '请选择部门。'
    return
  }

  submitting.value = true
  resetMessages()
  try {
    await verifyCurrentAccountPassword()
    await updateUserDepartmentApi(effectiveUserId.value, { departmentId })
    await fetchProfile()
    passwordForm.currentPassword = ''
    successMessage.value = '部门更新成功。'
  } catch (error) {
    errorMessage.value = error.message || '部门更新失败。'
  } finally {
    submitting.value = false
  }
}

async function openMyProfile() {
  await router.replace({ name: 'profile' })
}

watch(
  () => route.query.userId,
  () => {
    fetchProfile()
  }
)

onMounted(async () => {
  await Promise.all([fetchRoleOptions(), fetchDepartmentOptions()])
  await fetchProfile()
})
</script>

<template>
  <section>
    <h2>个人信息</h2>

    <div class="card">
      <p class="helper-text" v-if="canEditAdvancedByAdmin">
        当前为管理员查看其他用户模式，可修改该用户姓名、密码、角色与部门，保存前需验证当前登录密码。
      </p>
      <p class="helper-text" v-else>
        仅展示当前登录账号信息，支持修改自己的用户名和密码，保存前需验证当前登录密码。
      </p>
      <p v-if="errorMessage" class="error-text" style="margin-top: 8px;">{{ errorMessage }}</p>
      <p v-if="successMessage" style="margin-top: 8px; color: var(--ok);">{{ successMessage }}</p>
      <button
        v-if="isAdmin && canEditAdvancedByAdmin"
        class="btn btn-secondary"
        type="button"
        style="margin-top: 8px;"
        @click="openMyProfile"
      >
        返回我的个人信息
      </button>
    </div>

    <div class="card" style="margin-top: 14px;">
      <h3>{{ canEditAdvancedByAdmin ? '目标用户信息' : '当前账号信息' }}</h3>
      <div class="table-wrap" style="margin-top: 10px;">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>用户名</th>
              <th>角色</th>
              <th>部门</th>
              <th>状态</th>
              <th>最近登录</th>
              <th>创建时间</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td colspan="7">加载中...</td>
            </tr>
            <tr v-else-if="!profile">
              <td colspan="7">暂无个人信息。</td>
            </tr>
            <tr v-else>
              <td>{{ profile.id || '--' }}</td>
              <td>{{ profile.name || '--' }}</td>
              <td>{{ profile.roleName || profile.role || '--' }}</td>
              <td>{{ profile.department || profile.departmentId || '--' }}</td>
              <td>{{ profile.isActive === false ? '停用' : '启用' }}</td>
              <td>{{ formatDateTime(profile.lastLogin) }}</td>
              <td>{{ formatDateTime(profile.createdAt) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="card" style="margin-top: 14px;">
      <h3>修改用户名</h3>
      <div style="margin-top: 10px; max-width: 420px;">
        <label>新用户名</label>
        <input v-model.trim="profileForm.name" class="input" placeholder="请输入新用户名" />
        <button class="btn btn-primary" type="button" style="margin-top: 8px;" :disabled="submitting || loading" @click="handleRename">
          保存用户名
        </button>
      </div>
    </div>

    <div class="card" style="margin-top: 14px;">
      <h3>保存前验证</h3>
      <div style="margin-top: 10px; max-width: 420px;">
        <label>当前登录密码</label>
        <input
          v-model="passwordForm.currentPassword"
          type="password"
          class="input"
          placeholder="请输入当前登录账号密码"
          autocomplete="current-password"
        />
        <p class="helper-text" style="margin-top: 6px;">
          修改用户名、密码、角色或部门前，需要先校验当前登录账号密码。
        </p>
      </div>
    </div>

    <div class="card" style="margin-top: 14px;">
      <h3>修改密码</h3>
      <div class="form-row" style="margin-top: 10px;">
        <div>
          <label>新密码</label>
          <input v-model="passwordForm.password" type="password" class="input" placeholder="请输入新密码" />
        </div>
        <div>
          <label>确认新密码</label>
          <input v-model="passwordForm.confirmPassword" type="password" class="input" placeholder="请再次输入新密码" />
        </div>
      </div>
      <button class="btn btn-primary" type="button" style="margin-top: 8px;" :disabled="submitting || loading" @click="handlePasswordChange">
        保存密码
      </button>
    </div>

    <div v-if="canEditAdvancedByAdmin" class="card" style="margin-top: 14px;">
      <h3>管理员高级修改</h3>
      <div class="form-row" style="margin-top: 10px;">
        <div>
          <label>角色</label>
          <select v-model="profileForm.role" class="select">
            <option value="">请选择角色</option>
            <option v-for="item in roleOptions" :key="item.code" :value="item.code">
              {{ item.code }} / {{ item.name }}
            </option>
          </select>
          <button class="btn btn-primary" type="button" style="margin-top: 8px;" :disabled="submitting || loading" @click="handleRoleChange">
            保存角色
          </button>
        </div>

        <div>
          <label>部门</label>
          <select v-model="profileForm.departmentId" class="select">
            <option value="">请选择部门</option>
            <option v-for="item in departmentOptions" :key="item.id" :value="String(item.id)">
              {{ item.id }} / {{ item.name }}
            </option>
          </select>
          <button class="btn btn-primary" type="button" style="margin-top: 8px;" :disabled="submitting || loading" @click="handleDepartmentChange">
            保存部门
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

