import request from './request'

export const users = {
  list: () => request.get('/users'),
  craftsmen: () => request.get('/users/craftsmen'),
  create: (data) => request.post('/users', data),
  update: (id, data) => request.put(`/users/${id}`, data),
  delete: (id) => request.delete(`/users/${id}`)
}

export const instrumentTypes = {
  list: () => request.get('/instrument-types'),
  get: (id) => request.get(`/instrument-types/${id}`),
  create: (data) => request.post('/instrument-types', data),
  update: (id, data) => request.put(`/instrument-types/${id}`, data),
  delete: (id) => request.delete(`/instrument-types/${id}`)
}

export const clayBatches = {
  list: () => request.get('/clay-batches'),
  get: (id) => request.get(`/clay-batches/${id}`),
  create: (data) => request.post('/clay-batches', data),
  update: (id, data) => request.put(`/clay-batches/${id}`, data),
  delete: (id) => request.delete(`/clay-batches/${id}`)
}

export const workstations = {
  list: () => request.get('/workstations'),
  get: (id) => request.get(`/workstations/${id}`),
  create: (data) => request.post('/workstations', data),
  update: (id, data) => request.put(`/workstations/${id}`, data),
  delete: (id) => request.delete(`/workstations/${id}`)
}

export const testBatches = {
  list: () => request.get('/test-batches'),
  get: (id) => request.get(`/test-batches/${id}`),
  create: (data) => request.post('/test-batches', data),
  update: (id, data) => request.put(`/test-batches/${id}`, data),
  delete: (id) => request.delete(`/test-batches/${id}`)
}

export const orders = {
  list: (params) => request.get('/orders', { params }),
  pending: () => request.get('/orders/pending'),
  get: (id) => request.get(`/orders/${id}`),
  history: (id) => request.get(`/orders/${id}/history`),
  create: (data) => request.post('/orders', data),
  update: (id, data) => request.put(`/orders/${id}`, data),
  delete: (id) => request.delete(`/orders/${id}`),
  startForming: (id, data) => request.post(`/orders/${id}/start-forming`, data),
  completeForming: (id, data) => request.post(`/orders/${id}/complete-forming`, data),
  startTrimming: (id, data) => request.post(`/orders/${id}/start-trimming`, data),
  completeTrimming: (id, data) => request.post(`/orders/${id}/complete-trimming`, data),
  startTesting: (id, data) => request.post(`/orders/${id}/start-testing`, data),
  completeTesting: (id, data) => request.post(`/orders/${id}/complete-testing`, data),
  startReblowing: (id, data) => request.post(`/orders/${id}/start-reblowing`, data),
  completeReblowing: (id, data) => request.post(`/orders/${id}/complete-reblowing`, data),
  startRepair: (id, data) => request.post(`/orders/${id}/start-repair`, data),
  completeRepair: (id, data) => request.post(`/orders/${id}/complete-repair`, data),
  complete: (id, data) => request.post(`/orders/${id}/complete`, data),
  scrap: (id, data) => request.post(`/orders/${id}/scrap`, data)
}

export const exceptionHandling = {
  listByOrder: (orderId) => request.get(`/exception-handling/order/${orderId}`),
  create: (data) => request.post('/exception-handling', data),
  update: (id, data) => request.put(`/exception-handling/${id}`, data),
  updateStatus: (id, data) => request.put(`/exception-handling/${id}/status`, data),
  myPending: () => request.get('/exception-handling/my-pending'),
  statistics: () => request.get('/exception-handling/statistics')
}

export const statistics = {
  dashboard: () => request.get('/statistics/dashboard'),
  workstationLoad: () => request.get('/statistics/workstation-load'),
  instrumentDistribution: () => request.get('/statistics/instrument-distribution'),
  repairReasons: () => request.get('/statistics/repair-reasons'),
  statusSummary: () => request.get('/statistics/status-summary'),
  highScrapBatches: () => request.get('/statistics/high-scrap-batches'),
  reblowBacklog: () => request.get('/statistics/reblow-backlog'),
  repairAnomalies: () => request.get('/statistics/repair-anomalies'),
  abnormalOverview: () => request.get('/statistics/abnormal-overview'),
  abnormalDistribution: (dimension) => request.get('/statistics/abnormal-distribution', { params: { dimension } })
}
