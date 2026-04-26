<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { registerApi } from '@/api/auth'
import { listDepartmentsApi } from '@/api/departments'
import { DEPARTMENT_OPTIONS as DEFAULT_DEPARTMENT_OPTIONS, ROLE_OPTIONS } from '@/constants/domainOptions'

const router = useRouter()

const validRoleCodes = new Set(ROLE_OPTIONS.map((item) => item.code))

const form = reactive({
  name: '',
  password: '',
  confirmPassword: '',
  role: 'police_officer',
  departmentId: '1',
})

const loading = ref(false)
const errorMessage = ref('')
const successMessage = ref('')
const departmentRows = ref([])

const departmentOptions = computed(() => {
  if (departmentRows.value.length) {
    return departmentRows.value.filter((item) => item.isActive !== false)
  }
  return DEFAULT_DEPARTMENT_OPTIONS
})

const selectedRole = computed(() => ROLE_OPTIONS.find((item) => item.code === form.role))
const selectedDepartment = computed(() =>
  departmentOptions.value.find((item) => String(item.id) === form.departmentId)
)

async function fetchDepartments() {
  try {
    const response = await listDepartmentsApi({ isActive: true })
    const rows = Array.isArray(response) ? response : []
    departmentRows.value = rows
    if (rows.length && !rows.some((item) => String(item.id) === form.departmentId)) {
      form.departmentId = String(rows[0].id)
    }
  } catch {
    departmentRows.value = []
  }
}

async function handleRegister() {
  errorMessage.value = ''
  successMessage.value = ''

  if (!form.name || !form.password || !form.confirmPassword) {
    errorMessage.value = '请填写用户名、密码和确认密码。'
    return
  }

  if (form.password !== form.confirmPassword) {
    errorMessage.value = '两次输入的密码不一致。'
    return
  }

  if (!validRoleCodes.has(form.role)) {
    errorMessage.value = '角色编码不合法，请选择有效角色。'
    return
  }

  if (!selectedDepartment.value) {
    errorMessage.value = '请选择所属部门。'
    return
  }

  loading.value = true
  try {
    await registerApi({
      name: form.name,
      password: form.password,
      confirmPassword: form.confirmPassword,
      role: form.role,
      roleName: selectedRole.value?.label || undefined,
      department: selectedDepartment.value?.name || undefined,
      departmentId: selectedDepartment.value?.id,
    })

    successMessage.value = '注册成功，正在跳转登录页...'
    setTimeout(() => {
      router.replace({ path: '/login', query: { name: form.name, registered: '1' } })
    }, 500)
  } catch (error) {
    errorMessage.value = error.message || '注册失败。'
  } finally {
    loading.value = false
  }
}

onMounted(fetchDepartments)
</script>

<template>
  <div class="auth-shell">
    <div class="auth-card">
      <div class="auth-hero">
        <h2>用户注册</h2>
        <p class="helper-text">填写基础信息后创建账号。</p>
      </div>

      <div class="auth-grid">
        <div>
          <label for="name">用户名 *</label>
          <input id="name" v-model.trim="form.name" class="input" placeholder="请输入用户名" />
        </div>
        <div>
          <label for="departmentId">所属部门 *</label>
          <select id="departmentId" v-model="form.departmentId" class="select">
            <option v-for="item in departmentOptions" :key="item.id" :value="String(item.id)">
              {{ item.id }} / {{ item.name }}
            </option>
          </select>
        </div>

        <div>
          <label for="password">密码 *</label>
          <input id="password" v-model="form.password" class="input" type="password" placeholder="请输入密码" />
        </div>
        <div>
          <label for="confirmPassword">确认密码 *</label>
          <input id="confirmPassword" v-model="form.confirmPassword" class="input" type="password" placeholder="请再次输入密码" />
        </div>

        <div>
          <label for="role">角色 *</label>
          <select id="role" v-model="form.role" class="select">
            <option v-for="item in ROLE_OPTIONS" :key="item.code" :value="item.code">
              {{ item.code }} / {{ item.label }} ({{ item.enLabel }})
            </option>
          </select>
        </div>
        <div>
          <label for="roleName">角色名称</label>
          <input id="roleName" :value="selectedRole?.label || ''" class="input" readonly />
        </div>
      </div>

      <p v-if="errorMessage" class="error-text" style="margin-top: 12px;">{{ errorMessage }}</p>
      <p v-if="successMessage" style="margin-top: 12px; color: var(--ok); font-weight: 600;">{{ successMessage }}</p>

      <div class="auth-actions">
        <button class="btn btn-primary" type="button" :disabled="loading" @click="handleRegister">
          {{ loading ? '提交中...' : '注册' }}
        </button>
        <button class="btn btn-secondary" type="button" :disabled="loading" @click="router.replace('/login')">返回登录</button>
      </div>
    </div>
  </div>
</template>

