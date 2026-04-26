import http from './http'

export const loginApi = (payload) => http.post('/auth/login', payload)

export const registerApi = (payload) => http.post('/auth/register', payload)

export const refreshTokenApi = (refreshToken, accessToken) =>
  http.post('/auth/refresh', { refreshToken }, buildAuthConfig(accessToken))

export const logoutApi = (refreshToken, accessToken) =>
  http.post('/auth/logout', { refreshToken }, buildAuthConfig(accessToken))

function buildAuthConfig(accessToken) {
  if (!accessToken) {
	return undefined
  }
  return {
	headers: {
	  Authorization: `Bearer ${accessToken}`,
	},
  }
}

