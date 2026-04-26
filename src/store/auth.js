import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { getCurrentUserApi } from '@/api/users'
import { loginApi, logoutApi, refreshTokenApi } from '@/api/auth'

const AUTH_ACCOUNTS_KEY = 'auth.accounts'
const ACTIVE_ACCOUNT_ID_KEY = 'auth.activeAccountId'

const LEGACY_TOKEN_KEY = 'pcms_token'
const LEGACY_REFRESH_KEY = 'pcms_refresh_token'
const LEGACY_USER_KEY = 'pcms_user'
const LEGACY_SHARED_ACCOUNTS_KEY = 'auth.accounts'

const refreshInFlightByAccountId = new Map()
let syncBound = false

export const useAuthStore = defineStore('auth', () => {
  const accounts = ref(loadAccounts())
  const activeAccountId = ref(loadActiveAccountId(accounts.value))
  const loading = ref(false)

  const currentAccount = computed(() => {
    if (!activeAccountId.value) {
      return null
    }
    return accounts.value[activeAccountId.value] || null
  })

  const token = computed(() => currentAccount.value?.accessToken || '')
  const refreshToken = computed(() => currentAccount.value?.refreshToken || '')
  const user = computed(() => currentAccount.value?.user || null)
  const currentUserId = computed(() => activeAccountId.value || '')
  const sessionsByUserId = computed(() => accounts.value)
  const activeUserId = computed(() => activeAccountId.value)
  const isAuthenticated = computed(() => Boolean(token.value && currentUserId.value))

  function persistAccounts() {
    sessionStorage.setItem(AUTH_ACCOUNTS_KEY, JSON.stringify(accounts.value))
    // Clear old shared storage to avoid stale cross-tab state.
    localStorage.removeItem(LEGACY_SHARED_ACCOUNTS_KEY)
  }

  function persistActiveAccount() {
    if (activeAccountId.value && accounts.value[activeAccountId.value]) {
      sessionStorage.setItem(ACTIVE_ACCOUNT_ID_KEY, activeAccountId.value)
    } else {
      sessionStorage.removeItem(ACTIVE_ACCOUNT_ID_KEY)
    }
  }

  function setActiveAccount(accountId) {
    const normalizedAccountId = normalizeUserId(accountId)
    activeAccountId.value = normalizedAccountId && accounts.value[normalizedAccountId] ? normalizedAccountId : ''
    persistActiveAccount()
  }

  function setActiveUser(accountId) {
    setActiveAccount(accountId)
  }

  function upsertAccount(accountInput, shouldActivate = true) {
    const resolvedAccountId = resolveUserId({
      user: accountInput?.user,
      accessToken: accountInput?.accessToken,
      fallbackUserId: activeAccountId.value,
    })
    if (!resolvedAccountId) {
      throw new Error('无法识别当前用户身份，请重新登录。')
    }

    const previous = accounts.value[resolvedAccountId] || {}
    accounts.value = {
      ...accounts.value,
      [resolvedAccountId]: {
        accessToken: accountInput?.accessToken || previous.accessToken || '',
        refreshToken: accountInput?.refreshToken || previous.refreshToken || '',
        expiresAt: resolveExpiresAt(accountInput?.accessToken, accountInput?.expiresAt, previous.expiresAt),
        user: accountInput?.user || previous.user || null,
      },
    }

    if (shouldActivate) {
      activeAccountId.value = resolvedAccountId
    }
    persistAccounts()
    persistActiveAccount()
    return resolvedAccountId
  }

  function upsertSession(sessionInput, shouldActivate = true) {
    return upsertAccount(
      {
        accessToken: sessionInput?.accessToken,
        refreshToken: sessionInput?.refreshToken,
        expiresAt: sessionInput?.expiresAt,
        user: sessionInput?.user,
      },
      shouldActivate
    )
  }

  function setSession(authResponse) {
    return upsertAccount(
      {
        accessToken: authResponse?.token,
        refreshToken: authResponse?.refreshToken,
        expiresAt: authResponse?.expiresAt,
        user: authResponse?.user,
      },
      true
    )
  }

  function clearAccount(accountId = activeAccountId.value) {
    const normalizedAccountId = normalizeUserId(accountId)
    if (!normalizedAccountId || !accounts.value[normalizedAccountId]) {
      return
    }

    const nextAccounts = { ...accounts.value }
    delete nextAccounts[normalizedAccountId]
    accounts.value = nextAccounts

    if (activeAccountId.value === normalizedAccountId) {
      activeAccountId.value = Object.keys(nextAccounts)[0] || ''
    }

    persistAccounts()
    persistActiveAccount()
  }

  function clearSession(userId = activeAccountId.value) {
    clearAccount(userId)
  }

  async function login(payload) {
    loading.value = true
    try {
      const response = await loginApi(payload)
      setSession(response)
      await fetchCurrentUser()
      return response
    } finally {
      loading.value = false
    }
  }

  async function fetchCurrentUser(targetAccountId = activeAccountId.value) {
    const normalizedAccountId = normalizeUserId(targetAccountId)
    const account = normalizedAccountId ? accounts.value[normalizedAccountId] : null
    if (!account?.accessToken) {
      throw new Error('当前账号未登录')
    }

    const profile = await getCurrentUserApi({
      headers: {
        Authorization: `Bearer ${account.accessToken}`,
      },
    })

    upsertAccount(
      {
        accessToken: account.accessToken,
        refreshToken: account.refreshToken,
        expiresAt: account.expiresAt,
        user: profile,
      },
      normalizedAccountId === activeAccountId.value
    )
    return profile
  }

  async function initializeSession() {
    migrateLegacySession(accounts.value, activeAccountId)
    persistAccounts()
    persistActiveAccount()

    if (!token.value) {
      return
    }

    try {
      await fetchCurrentUser()
    } catch {
      try {
        await refreshAuthToken()
      } catch {
        clearAccount(activeAccountId.value)
      }
    }
  }

  async function refreshAuthToken(targetAccountId = activeAccountId.value) {
    const accountId = normalizeUserId(targetAccountId)
    const account = accountId ? accounts.value[accountId] : null
    if (!accountId || !account?.refreshToken || !account?.accessToken) {
      throw new Error('缺少刷新令牌')
    }

    if (refreshInFlightByAccountId.has(accountId)) {
      return refreshInFlightByAccountId.get(accountId)
    }

    const refreshPromise = (async () => {
      const response = await refreshTokenApi(account.refreshToken, account.accessToken)
      upsertAccount(
        {
          accessToken: response?.token,
          refreshToken: response?.refreshToken,
          expiresAt: response?.expiresAt,
          user: response?.user || account.user,
        },
        accountId === activeAccountId.value
      )
      await fetchCurrentUser(accountId)
      return response
    })()

    refreshInFlightByAccountId.set(accountId, refreshPromise)
    try {
      return await refreshPromise
    } catch (error) {
      clearAccount(accountId)
      throw error
    } finally {
      refreshInFlightByAccountId.delete(accountId)
    }
  }

  async function logoutCurrentAccount() {
    const accountId = activeAccountId.value
    const account = accountId ? accounts.value[accountId] : null
    try {
      if (account?.refreshToken && account?.accessToken) {
        await logoutApi(account.refreshToken, account.accessToken)
      }
    } finally {
      clearAccount(accountId)
    }
  }

  async function logoutAllAccounts() {
    const allAccounts = Object.entries(accounts.value)
    for (const [, account] of allAccounts) {
      try {
        if (account?.refreshToken && account?.accessToken) {
          await logoutApi(account.refreshToken, account.accessToken)
        }
      } catch {
        // Ignore individual logout failures and continue local cleanup.
      }
    }
    accounts.value = {}
    activeAccountId.value = ''
    persistAccounts()
    persistActiveAccount()
  }

  async function logout() {
    await logoutCurrentAccount()
  }

  async function switchAccount(userId) {
    const normalizedUserId = normalizeUserId(userId)
    if (!normalizedUserId || !accounts.value[normalizedUserId]) {
      throw new Error('账号会话不存在，请重新登录。')
    }
    setActiveAccount(normalizedUserId)
    await fetchCurrentUser()
  }

  function removeAccount(userId) {
    clearAccount(userId)
  }

  function getAccessToken(userId = activeAccountId.value) {
    const normalizedUserId = normalizeUserId(userId)
    if (!normalizedUserId) {
      return ''
    }
    return accounts.value[normalizedUserId]?.accessToken || ''
  }

  function applySyncedAccounts() {
    // No-op: accounts are intentionally isolated per tab via sessionStorage.
  }

  function bindCrossTabSync() {
    // Kept for compatibility with existing call sites.
    if (syncBound) {
      return
    }
    syncBound = true
  }

  return {
    accounts,
    activeAccountId,
    sessionsByUserId,
    activeUserId,
    currentUserId,
    token,
    refreshToken,
    user,
    loading,
    isAuthenticated,
    setActiveAccount,
    setActiveUser,
    setSession,
    switchAccount,
    removeAccount,
    getAccessToken,
    login,
    logout,
    logoutCurrentAccount,
    logoutAllAccounts,
    fetchCurrentUser,
    initializeSession,
    refreshAuthToken,
    clearSession,
    bindCrossTabSync,
  }
})

function loadAccounts() {
  const accounts =
    safeParse(sessionStorage.getItem(AUTH_ACCOUNTS_KEY)) ||
    safeParse(localStorage.getItem(LEGACY_SHARED_ACCOUNTS_KEY)) ||
    {}
  const normalized = {}

  for (const [rawUserId, account] of Object.entries(accounts)) {
    const userId = normalizeUserId(rawUserId)
    if (!userId || !account || typeof account !== 'object') {
      continue
    }
    normalized[userId] = {
      accessToken: String(account.accessToken || ''),
      refreshToken: String(account.refreshToken || ''),
      expiresAt: normalizeExpiresAt(account.expiresAt, account.accessToken),
      user: account.user || null,
    }
  }

  return normalized
}

function loadActiveAccountId(accounts) {
  const fromStorage = normalizeUserId(sessionStorage.getItem(ACTIVE_ACCOUNT_ID_KEY))
  if (fromStorage && accounts[fromStorage]) {
    return fromStorage
  }
  return Object.keys(accounts)[0] || ''
}

function migrateLegacySession(accounts, activeAccountIdRef) {
  const legacyToken = String(localStorage.getItem(LEGACY_TOKEN_KEY) || '')
  const legacyRefreshToken = String(localStorage.getItem(LEGACY_REFRESH_KEY) || '')
  const legacyUser = safeParse(localStorage.getItem(LEGACY_USER_KEY))
  if (!legacyToken && !legacyRefreshToken && !legacyUser) {
    return
  }

  const legacyUserId = resolveUserId({ user: legacyUser, accessToken: legacyToken })
  if (legacyUserId && !accounts[legacyUserId]) {
    accounts[legacyUserId] = {
      accessToken: legacyToken,
      refreshToken: legacyRefreshToken,
      expiresAt: normalizeExpiresAt(undefined, legacyToken),
      user: legacyUser,
    }
    activeAccountIdRef.value = legacyUserId
  }

  localStorage.removeItem(LEGACY_TOKEN_KEY)
  localStorage.removeItem(LEGACY_REFRESH_KEY)
  localStorage.removeItem(LEGACY_USER_KEY)
}

function resolveUserId({ user, accessToken, fallbackUserId }) {
  const fromUser = normalizeUserId(user?.id || user?.userId)
  if (fromUser) {
    return fromUser
  }

  const fromTokenSub = parseJwtSubject(accessToken)
  if (fromTokenSub) {
    return fromTokenSub
  }

  return normalizeUserId(fallbackUserId)
}

function resolveExpiresAt(accessToken, explicitExpiresAt, previousExpiresAt) {
  return normalizeExpiresAt(explicitExpiresAt, accessToken) || normalizeExpiresAt(previousExpiresAt)
}

function normalizeExpiresAt(value, tokenForFallback) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value
  }

  if (typeof value === 'string') {
    const fromNumber = Number(value)
    if (Number.isFinite(fromNumber) && fromNumber > 0) {
      return fromNumber
    }
    const parsed = new Date(value).getTime()
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed
    }
  }

  const tokenPayload = parseJwtPayload(tokenForFallback)
  const exp = Number(tokenPayload?.exp)
  if (Number.isFinite(exp) && exp > 0) {
    return exp * 1000
  }

  return null
}

function parseJwtSubject(token) {
  const payload = parseJwtPayload(token)
  return normalizeUserId(payload?.sub)
}

function parseJwtPayload(token) {
  const raw = String(token || '')
  if (!raw.includes('.')) {
    return null
  }
  const encodedPayload = raw.split('.')[1]
  if (!encodedPayload) {
    return null
  }

  try {
    const base64 = encodedPayload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = `${base64}${'='.repeat((4 - (base64.length % 4)) % 4)}`
    return JSON.parse(atob(padded))
  } catch {
    return null
  }
}

function normalizeUserId(value) {
  const userId = String(value || '').trim()
  return userId
}

function safeParse(value) {
  if (!value) {
    return null
  }

  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}
