import http from './http'

export const listDepartmentsApi = (params) => http.get('/departments', { params })

export const getDepartmentApi = (id) => http.get(`/departments/${id}`)

export const createDepartmentApi = (payload) => http.post('/departments', payload)

export const updateDepartmentApi = (id, payload) => http.put(`/departments/${id}`, payload)

export const updateDepartmentStatusApi = (id, payload) => http.put(`/departments/${id}/status`, payload)

export const deleteDepartmentApi = (id) => http.delete(`/departments/${id}`)

