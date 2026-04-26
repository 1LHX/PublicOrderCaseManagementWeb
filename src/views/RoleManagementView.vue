<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { createRoleApi, deleteRoleApi, listRolesApi, updateRoleApi, updateRoleStatusApi } from '@/api/roles'
import { useAuthStore } from '@/store/auth'
import { hasPermission } from '@/utils/permissions'

const authStore = useAuthStore()
const canManageRoles = computed(() => hasPermission(authStore.user, 'roleManagement'))

const filters = reactive({
  isActive: '',
})

const rows = ref([])
const loading = ref(false)
const errorMessage = ref('')
const submitting = ref(false)
const mode = ref('create')

const form = reactive({
  code: '',
  name: '',
  sortOrder: 0,
  isActive: true,
})

function resetForm() {
  mode.value = 'create'
  form.code = ''
  form.name = ''
  form.sortOrder = 0
  form.isActive = true
}

function startCreate() {
  resetForm()
  errorMessage.value = ''
}

function startEdit(item) {
  mode.value = 'edit'
  form.code = item.code
  form.name = item.name || ''
  form.sortOrder = Number(item.sortOrder ?? 0)
  form.isActive = item.isActive !== false
  errorMessage.value = ''
}

async function fetchRoles() {
  if (!canManageRoles.value) {
    rows.value = []
    errorMessage.value = '当前角色无角色管理权限。'
    return
  }

  loading.value = true
  errorMessage.value = ''
  try {
    const params = {
      isActive: filters.isActive === '' ? undefined : filters.isActive === 'true',
    }
    const response = await listRolesApi(params)
    rows.value = Array.isArray(response) ? response : []
  } catch (error) {
    errorMessage.value = error.message || '角色列表加载失败。'
  } finally {
    loading.value = false
  }
}

async function submitRole() {
  if (!canManageRoles.value) {
    errorMessage.value = '当前角色无此操作权限。'
    return
  }

  const code = form.code.trim()
  const name = form.name.trim()
  const sortOrder = Number(form.sortOrder)

  if (!code) {
    errorMessage.value = '角色编码不能为空。'
    return
  }
  if (!name) {
    errorMessage.value = '角色名称不能为空。'
    return
  }
  if (!Number.isFinite(sortOrder)) {
    errorMessage.value = '排序值必须是数字。'
    return
  }

  submitting.value = true
  errorMessage.value = ''
  try {
    if (mode.value === 'edit') {
      await updateRoleApi(code, { name, sortOrder })
    } else {
      await createRoleApi({ code, name, sortOrder, isActive: form.isActive })
    }
    await fetchRoles()
    resetForm()
  } catch (error) {
    errorMessage.value = error.message || (mode.value === 'edit' ? '角色更新失败。' : '角色创建失败。')
  } finally {
    submitting.value = false
  }
}

async function toggleRoleStatus(item) {
  if (!canManageRoles.value) {
    errorMessage.value = '当前角色无此操作权限。'
    return
  }
  if (item.code === 'admin') {
    errorMessage.value = 'admin 角色不可停用。'
    return
  }

  const nextStatus = !item.isActive
  const ok = window.confirm(`确认将角色“${item.name}”${nextStatus ? '启用' : '停用'}吗？`)
  if (!ok) return

  submitting.value = true
  errorMessage.value = ''
  try {
    await updateRoleStatusApi(item.code, { isActive: nextStatus })
    await fetchRoles()
  } catch (error) {
    errorMessage.value = error.message || '角色状态更新失败。'
  } finally {
    submitting.value = false
  }
}

async function removeRole(item) {
  if (!canManageRoles.value) {
    errorMessage.value = '当前角色无此操作权限。'
    return
  }
  if (item.code === 'admin') {
    errorMessage.value = 'admin 角色不可删除。'
    return
  }

  const ok = window.confirm(`确认删除角色“${item.name}”吗？该操作不可撤销。`)
  if (!ok) return

  submitting.value = true
  errorMessage.value = ''
  try {
    await deleteRoleApi(item.code)
    await fetchRoles()
    if (mode.value === 'edit' && form.code === item.code) {
      resetForm()
    }
  } catch (error) {
    errorMessage.value = error.message || '角色删除失败。'
  } finally {
    submitting.value = false
  }
}

function handleSearch() {
  fetchRoles()
}

onMounted(fetchRoles)
</script>

<template>
  <section>
    <h2>角色管理</h2>

    <div class="card">
      <p class="helper-text">仅管理员可维护角色；admin 角色不可停用或删除，被用户引用的角色由后端约束拦截。</p>

      <div class="form-row">
        <div>
          <label>状态</label>
          <select v-model="filters.isActive" class="select">
            <option value="">全部</option>
            <option value="true">启用</option>
            <option value="false">停用</option>
          </select>
        </div>
        <div style="display: flex; align-items: end; gap: 8px;">
          <button class="btn btn-primary" type="button" :disabled="!canManageRoles" @click="handleSearch">刷新</button>
          <button class="btn btn-secondary" type="button" :disabled="!canManageRoles || mode === 'create'" @click="startCreate">新建角色</button>
        </div>
      </div>

      <div class="grid-2" style="margin-top: 14px;">
        <div>
          <label>角色编码 *</label>
          <input v-model.trim="form.code" class="input" :readonly="mode === 'edit'" placeholder="例如：police_officer" />
        </div>
        <div>
          <label>角色名称 *</label>
          <input v-model.trim="form.name" class="input" placeholder="请输入角色名称" />
        </div>
        <div>
          <label>排序值 *</label>
          <input v-model="form.sortOrder" class="input" type="number" />
        </div>
        <div>
          <label>状态 *</label>
          <select v-model="form.isActive" class="select" :disabled="mode === 'edit'">
            <option :value="true">启用</option>
            <option :value="false">停用</option>
          </select>
        </div>
      </div>

      <div style="display: flex; gap: 8px; margin-top: 12px;">
        <button class="btn btn-primary" type="button" :disabled="!canManageRoles || submitting" @click="submitRole">
          {{ submitting ? '提交中...' : mode === 'edit' ? '保存修改' : '创建角色' }}
        </button>
        <button class="btn btn-secondary" type="button" :disabled="!canManageRoles || submitting" @click="resetForm">重置</button>
      </div>

      <p v-if="errorMessage" class="error-text" style="margin-top: 8px;">{{ errorMessage }}</p>
    </div>

    <div class="card" style="margin-top: 14px;">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>编码</th>
              <th>名称</th>
              <th>排序</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td colspan="5">加载中...</td>
            </tr>
            <tr v-else-if="rows.length === 0">
              <td colspan="5">暂无角色数据。</td>
            </tr>
            <tr v-for="item in rows" :key="item.code">
              <td>{{ item.code }}</td>
              <td>{{ item.name }}</td>
              <td>{{ item.sortOrder ?? 0 }}</td>
              <td>
                <span :class="['badge', item.isActive ? 'badge-ok' : 'badge-warning']">
                  {{ item.isActive ? '启用' : '停用' }}
                </span>
              </td>
              <td>
                <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                  <button class="btn btn-secondary" type="button" :disabled="!canManageRoles" @click="startEdit(item)">编辑</button>
                  <button class="btn btn-secondary" type="button" :disabled="!canManageRoles || item.code === 'admin'" @click="toggleRoleStatus(item)">
                    {{ item.isActive ? '停用' : '启用' }}
                  </button>
                  <button class="btn btn-danger" type="button" :disabled="!canManageRoles || item.code === 'admin'" @click="removeRole(item)">删除</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

