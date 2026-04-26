import http from './http'

export const listRolesApi = (params) => http.get('/roles', { params })

export const getRoleApi = (code) => http.get(`/roles/${code}`)

export const createRoleApi = (payload) => http.post('/roles', payload)

export const updateRoleApi = (code, payload) => http.put(`/roles/${code}`, payload)

export const updateRoleStatusApi = (code, payload) => http.put(`/roles/${code}/status`, payload)

export const deleteRoleApi = (code) => http.delete(`/roles/${code}`)

