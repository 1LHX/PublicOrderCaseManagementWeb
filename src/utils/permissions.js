const ROLE_ALIASES = {
  ADMIN: ['admin', 'ADMIN', 'ROLE_ADMIN', 'ADMINISTRATOR', '案件管理员', '管理员'],
  OFFICER: ['police_officer', 'OFFICER', 'ROLE_OFFICER', 'POLICE_OFFICER', 'POLICE OFFICER', '办案民警', '民警'],
  LEGAL: ['legal_officer', 'LEGAL', 'LEGAL_REVIEWER', 'REVIEWER', 'LEGAL OFFICER', '法制审核员', '法制员'],
  CHIEF: ['supervisor', 'SUPERVISOR', 'CHIEF', 'DIRECTOR', 'TEAM LEADER', '所长', '主管', '队长'],
}

export const PERMISSIONS = {
  menuDashboard: ['OFFICER', 'LEGAL', 'CHIEF'],
  menuCases: ['OFFICER', 'LEGAL', 'CHIEF'],
  menuProcess: ['OFFICER', 'LEGAL', 'CHIEF'],
  menuProfile: ['OFFICER', 'LEGAL', 'CHIEF'],
  menuEvidence: ['OFFICER', 'LEGAL', 'CHIEF'],
  menuDocuments: ['OFFICER', 'LEGAL', 'CHIEF'],
  menuStats: [],
  menuUsers: ['ADMIN'],
  menuRoles: ['ADMIN'],
  menuDepartments: ['ADMIN'],
  profileAccess: ['ADMIN', 'OFFICER', 'LEGAL', 'CHIEF'],

  caseCreate: ['OFFICER'],
  caseEdit: ['OFFICER'],
  caseAssign: ['ADMIN', 'CHIEF'],
  caseDelete: ['CHIEF'],
  evidenceUpload: ['OFFICER'],
  evidenceEdit: ['ADMIN', 'OFFICER', 'LEGAL', 'CHIEF'],
  evidenceDelete: ['ADMIN', 'OFFICER', 'LEGAL', 'CHIEF'],

  processStatusTransition: ['OFFICER', 'CHIEF'],
  processAccept: ['OFFICER'],
  processAssign: ['CHIEF'],
  processSubmitReview: ['OFFICER'],
  processApproveReview: ['LEGAL'],
  processRejectReview: ['LEGAL'],
  processDecision: ['CHIEF'],
  processExecution: ['OFFICER'],
  processArchive: ['CHIEF'],

  workflowStart: ['OFFICER'],
  workflowApprove: ['LEGAL', 'CHIEF'],
  workflowReject: ['LEGAL', 'CHIEF'],

  userManagement: ['ADMIN', 'CHIEF'],
  userManagementWrite: ['ADMIN'],
  roleManagement: ['ADMIN'],
  departmentManagement: ['ADMIN'],
}

function normalizeRole(raw) {
  const value = String(raw || '').trim().toUpperCase()
  if (!value) {
    return ''
  }

  for (const [roleKey, aliases] of Object.entries(ROLE_ALIASES)) {
    if (aliases.some((alias) => alias.toUpperCase() === value)) {
      return roleKey
    }
  }

  return value
}

export function getUserRoleKey(user) {
  return normalizeRole(user?.role) || normalizeRole(user?.roleName)
}

export function hasPermission(user, permissionKey) {
  const roleKey = getUserRoleKey(user)
  const allowList = PERMISSIONS[permissionKey] || []
  return allowList.includes(roleKey)
}

export function canEditCase(user, caseDetail) {
  if (!user || !caseDetail) return false
  const status = caseDetail.status
  if (status === 'REGISTERED') {
    return user.id === caseDetail.creatorId
  } else if (status === 'ACCEPTED' || status === 'INVESTIGATING') {
    if (caseDetail.handlingOfficerId) {
      return user.id === caseDetail.handlingOfficerId
    } else {
      return user.id === caseDetail.creatorId
    }
  }
  return false
}

export function canAssignCase(user) {
  return hasPermission(user, 'processAssign') || hasPermission(user, 'caseAssign')
}
