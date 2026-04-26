import http from './http'

export const getCasesOverviewApi = (params) => http.get('/statistics/cases-overview', { params })

export const getCreatedCasesTrendApi = (params) => http.get('/statistics/created-cases-trend', { params })

export const getRegionHotspotsApi = (params) => http.get('/statistics/region-hotspots', { params })

export const getOfficerEfficiencyApi = (params) => http.get('/statistics/officer-efficiency', { params })

export const getReviewPassRateApi = (params) => http.get('/statistics/review-pass-rate', { params })

export const getCurrentOnlineUsersApi = () => http.get('/statistics/current-online-users')

export const getTotalUsersApi = () => http.get('/statistics/total-users')

export const getPoliceOfficersApi = () => http.get('/statistics/police-officers')

export const getTotalCasesApi = () => http.get('/statistics/total-cases')

export const getOpenCasesApi = () => http.get('/statistics/open-cases')

export const getClosedCasesApi = () => http.get('/statistics/closed-cases')

export const getOverdueCasesApi = () => http.get('/statistics/overdue-cases')

export const getNearDeadlineCasesApi = (params) => http.get('/statistics/near-deadline-cases', { params })

