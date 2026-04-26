import http from './http'

export const getCaseTypesApi = () => http.get('/dictionaries/case-types')
