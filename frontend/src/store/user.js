import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { login, getCurrentUser } from '@/api/auth'

export const useUserStore = defineStore('user', () => {
  const token = ref(localStorage.getItem('token') || '')
  const user = ref(JSON.parse(localStorage.getItem('user') || 'null'))

  const isLoggedIn = computed(() => !!token.value)
  const isAdmin = computed(() => user.value?.role === 'admin')
  const isCraftsman = computed(() => user.value?.role === 'craftsman' || user.value?.role === 'admin')

  async function doLogin(username, password) {
    const response = await login(username, password)
    token.value = response.token
    user.value = response.user
    localStorage.setItem('token', response.token)
    localStorage.setItem('user', JSON.stringify(response.user))
    return response
  }

  function logout() {
    token.value = ''
    user.value = null
    localStorage.removeItem('token')
    localStorage.removeItem('user')
  }

  async function fetchCurrentUser() {
    if (token.value) {
      try {
        const response = await getCurrentUser()
        user.value = response.user
      } catch (error) {
        logout()
      }
    }
  }

  return {
    token,
    user,
    isLoggedIn,
    isAdmin,
    isCraftsman,
    doLogin,
    logout,
    fetchCurrentUser
  }
})
