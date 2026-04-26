import { createRouter, createWebHistory } from 'vue-router'
import { hasPermission } from '@/utils/permissions'
import { useAuthStore } from '@/store/auth'

const routes = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/views/RegisterView.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: '/dashboard' },
      { path: 'dashboard', name: 'dashboard', component: () => import('@/views/DashboardView.vue'), meta: { permissionKey: 'menuDashboard' } },
      { path: 'cases', name: 'cases', component: () => import('@/views/CaseListView.vue'), meta: { permissionKey: 'menuCases' } },
      { path: 'cases/new', name: 'case-create', component: () => import('@/views/CaseFormView.vue'), meta: { permissionKey: 'caseCreate' } },
      { path: 'cases/:id/view', name: 'case-view', component: () => import('@/views/CaseDetailView.vue'), meta: { permissionKey: 'menuCases' } },
      { path: 'cases/:id/edit', name: 'case-edit', component: () => import('@/views/CaseFormView.vue'), meta: { permissionKey: 'caseEdit' } },
      { path: 'process', name: 'process', component: () => import('@/views/CaseProcessView.vue'), meta: { permissionKey: 'menuProcess' } },
      { path: 'profile', name: 'profile', component: () => import('@/views/ProfileView.vue'), meta: { permissionKey: 'profileAccess' } },
      { path: 'evidence', name: 'evidence', component: () => import('@/views/EvidenceView.vue'), meta: { permissionKey: 'menuEvidence' } },
      { path: 'users', name: 'users', component: () => import('@/views/UserManagementView.vue'), meta: { permissionKey: 'menuUsers' } },
      { path: 'roles', name: 'roles', component: () => import('@/views/RoleManagementView.vue'), meta: { permissionKey: 'menuRoles' } },
      { path: 'departments', name: 'departments', component: () => import('@/views/DepartmentManagementView.vue'), meta: { permissionKey: 'menuDepartments' } },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/dashboard',
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

const AUTH_HOME_CANDIDATES = [
  { path: '/dashboard', permissionKey: 'menuDashboard' },
  { path: '/cases', permissionKey: 'menuCases' },
  { path: '/process', permissionKey: 'menuProcess' },
  { path: '/profile', permissionKey: 'profileAccess' },
  { path: '/users', permissionKey: 'menuUsers' },
  { path: '/roles', permissionKey: 'menuRoles' },
  { path: '/departments', permissionKey: 'menuDepartments' },
]

function resolveHomePath(user) {
  const firstMatch = AUTH_HOME_CANDIDATES.find((item) => hasPermission(user, item.permissionKey))
  return firstMatch?.path || '/profile'
}

router.beforeEach((to) => {
  const authStore = useAuthStore()
  const homePath = resolveHomePath(authStore.user)

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (to.meta.guestOnly && authStore.isAuthenticated) {
    return { path: homePath }
  }

  if (authStore.isAuthenticated && to.meta.permissionKey) {
    if (!hasPermission(authStore.user, to.meta.permissionKey)) {
      if (to.path === homePath) {
        return true
      }
      return { path: homePath }
    }
  }

  if (to.name === 'evidence') {
    const caseId = String(to.query.caseId || '').trim()
    const from = String(to.query.from || '').trim().toLowerCase()
    if (!caseId || from !== 'detail') {
      return { path: '/cases' }
    }
  }

  return true
})


export default router
