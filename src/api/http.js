import axios from 'axios'

const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 15000,
})

async function getAuthStore() {
  const { useAuthStore } = await import('@/store/auth')
  return useAuthStore()
}

function isAuthEndpoint(url) {
  const normalized = String(url || '')
  return /\/auth\/(login|refresh|logout)/.test(normalized)
}

http.interceptors.request.use(async (config) => {
  const authStore = await getAuthStore()
  const token = authStore.getAccessToken()
  if (token) {
    config.headers = config.headers || {}
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

http.interceptors.response.use(
  (response) => {
    const payload = response.data
    if (payload && typeof payload.code === 'number') {
      if (payload.code === 200) {
        return payload.data
      }
      return Promise.reject(new Error(payload.message || '请求失败'))
    }
    return payload
  },
  async (error) => {
    const status = error?.response?.status
    const originalConfig = error?.config || {}

    if (status === 401 && !originalConfig._retry && !isAuthEndpoint(originalConfig.url)) {
      try {
        const authStore = await getAuthStore()
        if (!authStore.currentUserId) {
          throw new Error('当前账号未登录')
        }

        await authStore.refreshAuthToken()
        originalConfig._retry = true
        originalConfig.headers = originalConfig.headers || {}
        originalConfig.headers.Authorization = `Bearer ${authStore.getAccessToken()}`
        return http.request(originalConfig)
      } catch {
        // Fall through to wrapped error.
      }
    }

    const backendMessage = error?.response?.data?.message
    const fallbackMessage = error?.message || '网络异常'
    const wrapped = new Error(backendMessage || fallbackMessage)
    wrapped.status = status
    wrapped.url = error?.config?.url
    return Promise.reject(wrapped)
  }
)

export default http
