import http from './http'

export const createCaseApi = (payload) => http.post('/cases', payload)

export const listCasesApi = (params) => http.get('/cases', { params })

export const listArchivedCasesApi = (params) => http.get('/cases/archived', { params })

export const listDeadlineWarningsApi = (params) => http.get('/cases/deadline-warnings', { params })

export const listOverdueCasesApi = (params) => http.get('/cases/overdue', { params })

export const getCaseDetailApi = (id) => http.get(`/cases/${id}`)

export const exportCaseDossierApi = (id) => http.get(`/cases/${id}/export`)

export const deleteCaseApi = (id) => http.delete(`/cases/${id}`)

export const deleteCasesApi = (ids) => http.delete('/cases/batch', { data: { ids } })

export const updateCaseApi = (id, payload) => http.put(`/cases/${id}`, payload)

export const acceptCaseApi = (id) => http.post(`/cases/${id}/accept`)

export const assignCaseApi = (id, handlingOfficerId) =>
  http.post(`/cases/${id}/assign`, { handlingOfficerId })

export const transitionCaseStatusApi = (id, payload) =>
  http.post(`/cases/${id}/status-transitions`, payload)

export const listCaseProcessesApi = (id) => http.get(`/cases/${id}/processes`)

export const addCaseEvidenceApi = (id, payload) => http.post(`/cases/${id}/evidences`, payload)

export const listCaseEvidencesApi = (id, params) => http.get(`/cases/${id}/evidences`, { params })

export const updateCaseEvidenceApi = (caseId, evidenceId, payload) =>
  http.put(`/cases/${caseId}/evidences/${evidenceId}`, payload)

export const deleteCaseEvidenceApi = (caseId, evidenceId) =>
  http.delete(`/cases/${caseId}/evidences/${evidenceId}`)

export const submitLegalReviewApi = (id, comment) =>
  http.post(`/cases/${id}/legal-review/submit`, { comment })

export const approveLegalReviewApi = (id, comment) =>
  http.post(`/cases/${id}/legal-review/approve`, { comment })

export const rejectLegalReviewApi = (id, reason) =>
  http.post(`/cases/${id}/legal-review/reject`, { reason })

export const saveDecisionApi = (id, payload) => http.post(`/cases/${id}/decision`, payload)

export const recordExecutionApi = (id, payload) => http.post(`/cases/${id}/execution`, payload)

export const archiveCaseApi = (id) => http.post(`/cases/${id}/archive`)

export const unarchiveCaseApi = (id) => http.post(`/cases/${id}/unarchive`)
