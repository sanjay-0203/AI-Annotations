# AnnotateIQ — Workspace

## Overview

Full-stack B2B SaaS platform for AI data annotation management.
Built as a pnpm monorepo with React+Vite frontend, Express API server, and PostgreSQL.

## Product

**AnnotateIQ** — Three user portals:
- **Admin**: Dashboard, Projects, Tasks, Clients, Workforce, Exports
- **Annotator**: Task queue + bounding-box annotation workspace
- **Client**: Project portal with real-time progress tracking

## Architecture

```
artifacts/
  annotateiq/        React+Vite frontend (port 22363, previewPath /)
  api-server/        Express API server (port 8080, previewPath /api)
lib/
  api-spec/          OpenAPI spec + Orval codegen (generates api-client-react + api-zod)
  api-client-react/  React Query hooks + custom-fetch (with setAuthTokenGetter)
  api-zod/           Zod schemas from OpenAPI spec
  db/                Drizzle ORM schemas + client
```

## Stack

- **Monorepo**: pnpm workspaces
- **Node.js**: 24, **TypeScript**: 5.9
- **Frontend**: React 19 + Vite 7 + Tailwind v4 + shadcn/ui + Recharts + Wouter
- **Backend**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Auth**: Base64 token (userId:email:timestamp), stored in localStorage as `auth_token`
- **Validation**: Zod + drizzle-zod
- **API codegen**: Orval from OpenAPI spec
- **Build**: esbuild

## Database Schema (lib/db/src/schema/)

- `users` — id, name, email, password_hash, role (admin|annotator|reviewer|client), tier, accuracyScore, tasksCompleted, streakDays, avgTimePerTask, isActive, clientId
- `clients` — id, name, email, company, billingPlan
- `projects` — id, name, description, clientId, status, priority, deadline, guidelines, slaStatus
- `label_classes` — id, projectId, name, color, parentId
- `tasks` — id, projectId, imageUrl, status, assignedTo, rejectionNote, flagReason, completedAt
- `annotations` — id, taskId, annotatorId, labelClass, type, coordinates, confidence, notes
- `exports` — id, projectId, format, status, taskCount, fileSizeBytes, downloadUrl, createdBy
- `activity_events` — id, type, message, projectId, projectName, userId, userName

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## Auth Flow

Password hashed with SHA-256 + salt `annotateiq_salt`.
Token format: `base64(userId:email:timestamp)`.
Frontend: `setAuthTokenGetter(() => localStorage.getItem("auth_token"))` in main.tsx.
Backend: `Authorization: Bearer <token>` header parsed in auth middleware.

## Demo Accounts (all use password: "password")

| Email | Role |
|-------|------|
| admin@annotateiq.com | admin |
| annotator@annotateiq.com | annotator (Maria Santos) |
| james@annotateiq.com | annotator (James Okafor) |
| client@annotateiq.com | client |

## API Routes

All routes prefixed with `/api`:
- `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`
- `GET /users`, `POST /users`, `GET /users/:id`, `PATCH /users/:id`
- `GET /clients`, `POST /clients`, `GET /clients/:id`, `PATCH /clients/:id`
- `GET /projects`, `POST /projects`, `GET /projects/:id`, `PATCH /projects/:id`, `GET /projects/:id/stats`
- `GET /tasks`, `POST /tasks`, `GET /tasks/:id`, `PATCH /tasks/:id`
- `POST /tasks/:id/assign`, `POST /tasks/:id/submit`, `POST /tasks/:id/approve`, `POST /tasks/:id/reject`, `POST /tasks/:id/flag`
- `GET /tasks/:id/annotations`, `PUT /tasks/:id/annotations`
- `GET /workforce/annotators`, `GET /workforce/annotators/:id/performance`
- `GET /exports`, `POST /exports`
- `GET /dashboard/summary`, `GET /dashboard/activity`, `GET /dashboard/sla`

## Codegen Notes

After codegen (`orval`), `lib/api-zod/src/index.ts` is overwritten by a post-step to only `export * from "./generated/api"` to avoid double-export conflicts.
