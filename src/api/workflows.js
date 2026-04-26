import http from './http'

function withIdempotency(headers = {}) {
  return {
    headers: {
      ...headers,
      'Idempotency-Key': `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    },
  }
}

export const startCaseWorkflowApi = (caseId, flowType, payload = {}) =>
  http.post(`/cases/${caseId}/workflows/${flowType}/start`, payload, withIdempotency())

export const listCaseWorkflowsApi = (caseId) => http.get(`/cases/${caseId}/workflows`)

export const getWorkflowInstanceApi = (instanceId) => http.get(`/workflows/instances/${instanceId}`)

export const listMyPendingWorkflowTasksApi = () => http.get('/workflows/tasks/my-pending')

export const approveWorkflowTaskApi = (taskId, payload = {}) =>
  http.post(`/workflows/tasks/${taskId}/approve`, payload, withIdempotency())

export const rejectWorkflowTaskApi = (taskId, payload = {}) =>
  http.post(`/workflows/tasks/${taskId}/reject`, payload, withIdempotency())

