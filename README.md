# Public Order Case Management Web

Vue 3 frontend for the Public Order Case Management System.

## Implemented Scope

- Authentication and session persistence (`/api/auth/login`, `/api/auth/logout`, `/api/auth/refresh`)
- Current user and user list integration (`/api/users/me`, `/api/users`)
- Dashboard, user management, role management, department management, and AI assistant connected to available backend APIs
- Case ledger, process tracking, evidence table, document generation, and statistics as mock-driven modules ready for backend API replacement
- Case modification permissions: Only creator can edit in REGISTERED status; in ACCEPTED/INVESTIGATING status, only assigned handling officer if assigned, otherwise only creator; supervisors/admins can reassign handling officers.

## Tech Stack

- Vue 3 + Vite
- Vue Router
- Pinia
- Axios

## Project Setup

```sh
npm install
```

## Run Development Server

```sh
npm run dev
```

Default dev proxy forwards `/api/*` to `http://localhost:8080`.

## Production Build

```sh
npm run build
```

## Backend Integration Notes

Available backend controllers currently exposed:

- `/api/auth/*`
- `/api/users`, `/api/users/me`
- `/api/roles`
- `/api/departments`
- `/api/dashscope/*`

Admin-only management screens:

- `用户管理` — list, rename, change password, change role, enable/disable, delete
- `角色管理` — list, create, update, enable/disable, delete
- `部门管理` — list/detail, create, update, enable/disable, delete

Modules currently using local mock data in `src/mock/caseData.js`:

- Case ledger (`/cases`)
- Case process (`/process`)
- Evidence (`/evidence`)
- Documents (`/documents`)
- Statistics (`/stats`)

When backend endpoints for cases/process/evidence/statistics/documents are ready, replace the mock access with API calls in `src/api/` and related views.
