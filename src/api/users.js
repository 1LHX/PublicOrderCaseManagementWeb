import http from './http'

export const getCurrentUserApi = (config) => http.get('/users/me', config)

export const listUsersApi = (params) => http.get('/users', { params })

export const updateUserNameApi = (id, payload) => http.put(`/users/${id}/name`, payload)

export const changeUserPasswordApi = (id, payload) => http.put(`/users/${id}/password`, payload)

export const updateUserRoleApi = (id, payload) => http.put(`/users/${id}/role`, payload)

export const updateUserDepartmentApi = (id, payload) => http.put(`/users/${id}/department`, payload)

export const updateUserStatusApi = (id, payload) => http.put(`/users/${id}/status`, payload)

export const deleteUserApi = (id) => http.delete(`/users/${id}`)

export const deleteUsersApi = (ids) => http.delete('/users/batch', { data: { ids } })

