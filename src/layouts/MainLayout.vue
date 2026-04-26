<script setup>
import { computed, onMounted } from 'vue'
import { useRouter, RouterLink, RouterView } from 'vue-router'
import { useAuthStore } from '@/store/auth'
import { hasPermission } from '@/utils/permissions'

const router = useRouter()
const authStore = useAuthStore()

const menus = [
  { label: '工作台', to: '/dashboard', permissionKey: 'menuDashboard' },
  { label: '案件台账', to: '/cases', permissionKey: 'menuCases' },
  { label: '个人信息', to: '/profile', permissionKey: 'menuProfile' },
  { label: '用户管理', to: '/users', permissionKey: 'menuUsers' },
  { label: '角色管理', to: '/roles', permissionKey: 'menuRoles' },
  { label: '部门管理', to: '/departments', permissionKey: 'menuDepartments' },
]

const visibleMenus = computed(() =>
  menus.filter((item) => hasPermission(authStore.user, item.permissionKey))
)

const accountOptions = computed(() =>
  Object.entries(authStore.sessionsByUserId)
    .map(([userId, session]) => ({
      userId,
      name: session?.user?.name || `用户${userId}`,
      roleName: session?.user?.roleName || session?.user?.role || '未知角色',
    }))
    .filter((item) => item.userId)
)

const userName = computed(() => authStore.user?.name || '未知用户')
const userRole = computed(() => authStore.user?.roleName || authStore.user?.role || '访客')
const activeUserId = computed(() => authStore.currentUserId)

async function handleSwitchAccount(event) {
  const targetUserId = String(event?.target?.value || '')
  if (!targetUserId || targetUserId === authStore.currentUserId) {
    return
  }
  await authStore.switchAccount(targetUserId)
  const newUser = authStore.user
  if (hasPermission(newUser, 'menuDashboard')) {
    await router.replace('/dashboard')
  } else {
    await router.replace('/users')
  }
}

async function handleLogout() {
  await authStore.logoutCurrentAccount()
  await router.replace('/login')
}

onMounted(() => {
  if (router.currentRoute.value.path === '/dashboard' && !hasPermission(authStore.user, 'menuDashboard')) {
    router.replace('/users')
  }
})
</script>

<template>
  <div class="app-layout">
    <aside class="sidebar">
      <div class="brand-panel">
        <div class="brand-mark">治</div>
        <div>
          <h1>治安案件管理</h1>
          <p class="sidebar-subtitle">统一管理 · 协同办案</p>
        </div>
      </div>

      <nav class="sidebar-nav">
        <RouterLink v-for="item in visibleMenus" :key="item.to" class="nav-link" :to="item.to">
          {{ item.label }}
        </RouterLink>
      </nav>
    </aside>

    <section class="main-panel">
      <header class="topbar">
        <div class="topbar-title">
          <p class="topbar-caption">当前会话</p>
          <div class="topbar-userline">
            <strong>{{ userName }}</strong>
            <span class="badge badge-neutral">{{ userRole }}</span>
          </div>
        </div>

        <div class="topbar-actions">
          <select
            v-if="accountOptions.length > 1"
            class="select topbar-select"
            :value="activeUserId"
            @change="handleSwitchAccount"
          >
            <option v-for="item in accountOptions" :key="item.userId" :value="item.userId">
              {{ item.name }} (ID: {{ item.userId }})
            </option>
          </select>
          <button class="btn btn-secondary" type="button" @click="handleLogout">退出登录</button>
        </div>
      </header>

      <main class="page-body">
        <div class="page-container">
          <RouterView />
        </div>
      </main>
    </section>
  </div>
</template>

