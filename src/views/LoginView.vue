<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/store/auth'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const form = reactive({
  name: '',
  password: '',
})
const errorMessage = ref('')
const infoMessage = ref('')

onMounted(() => {
  const queryName = String(route.query.name || '').trim()
  if (queryName) {
    form.name = queryName
  }
  if (route.query.registered === '1') {
    infoMessage.value = '注册成功，请使用新账号登录。'
  }
})

async function handleLogin() {
  errorMessage.value = ''
  if (!form.name || !form.password) {
    errorMessage.value = '请输入用户名和密码。'
    return
  }

  try {
    await authStore.login(form)
    const redirectTo = route.query.redirect || '/dashboard'
    await router.replace(redirectTo)
  } catch (error) {
    errorMessage.value = error.message || '登录失败。'
  }
}

async function fillDemo(role) {
  if (role === 'admin') {
    form.name = 'admin'
  } else {
    form.name = 'zhangsan'
  }
  form.password = '123456'
  await handleLogin()
}
</script>

<template>
  <div class="auth-shell">
    <div class="auth-card">
      <div class="auth-hero">
        <h2>治安案件管理系统</h2>
        <p class="helper-text">请输入后端账号凭据完成登录。</p>
      </div>

      <div>
        <label for="name">用户名</label>
        <input id="name" v-model.trim="form.name" class="input" placeholder="请输入用户名" />
      </div>

      <div style="margin-top: 12px;">
        <label for="password">密码</label>
        <input id="password" v-model="form.password" class="input" type="password" placeholder="请输入密码" />
      </div>

      <p v-if="errorMessage" class="error-text" style="margin-top: 12px;">{{ errorMessage }}</p>
      <p v-if="infoMessage" style="margin-top: 12px; color: var(--ok); font-weight: 600;">{{ infoMessage }}</p>

      <div class="auth-actions">
        <button class="btn btn-primary" type="button" :disabled="authStore.loading" @click="handleLogin">
          {{ authStore.loading ? '登录中...' : '登录' }}
        </button>
        <button class="btn btn-secondary" type="button" :disabled="authStore.loading" @click="fillDemo('officer')">快捷民警</button>
        <button class="btn btn-secondary" type="button" :disabled="authStore.loading" @click="fillDemo('admin')">快捷管理员</button>
        <button class="btn btn-secondary" type="button" :disabled="authStore.loading" @click="router.push('/register')">去注册</button>
      </div>
    </div>
  </div>
</template>
