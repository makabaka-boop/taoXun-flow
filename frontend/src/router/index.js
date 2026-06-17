import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '@/store/user'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue'),
    meta: { requiresAuth: false }
  },
  {
    path: '/',
    name: 'Layout',
    component: () => import('@/views/Layout.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'Dashboard',
        component: () => import('@/views/Dashboard.vue'),
        meta: { requiresAuth: true }
      },
      {
        path: 'orders',
        name: 'Orders',
        component: () => import('@/views/Orders.vue'),
        meta: { requiresAuth: true }
      },
      {
        path: 'craftsman',
        name: 'Craftsman',
        component: () => import('@/views/Craftsman.vue'),
        meta: { requiresAuth: true }
      },
      {
        path: 'instrument-types',
        name: 'InstrumentTypes',
        component: () => import('@/views/InstrumentTypes.vue'),
        meta: { requiresAuth: true, requiresAdmin: true }
      },
      {
        path: 'clay-batches',
        name: 'ClayBatches',
        component: () => import('@/views/ClayBatches.vue'),
        meta: { requiresAuth: true, requiresAdmin: true }
      },
      {
        path: 'workstations',
        name: 'Workstations',
        component: () => import('@/views/Workstations.vue'),
        meta: { requiresAuth: true, requiresAdmin: true }
      },
      {
        path: 'test-batches',
        name: 'TestBatches',
        component: () => import('@/views/TestBatches.vue'),
        meta: { requiresAuth: true, requiresAdmin: true }
      },
      {
        path: 'users',
        name: 'Users',
        component: () => import('@/views/Users.vue'),
        meta: { requiresAuth: true, requiresAdmin: true }
      }
    ]
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const userStore = useUserStore()
  
  if (to.meta.requiresAuth && !userStore.isLoggedIn) {
    next('/login')
  } else if (to.meta.requiresAdmin && !userStore.isAdmin) {
    next('/')
  } else if (to.path === '/login' && userStore.isLoggedIn) {
    next('/')
  } else {
    next()
  }
})

export default router
