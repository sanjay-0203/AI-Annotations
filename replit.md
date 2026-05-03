# AnnotateIQ

A full-stack B2B SaaS platform for AI data annotation management with three portals: Admin, Annotator, and Client.

## Architecture

- **Frontend**: React + Vite (artifact: `annotateiq`, preview at `/`)
- **Backend**: Express API server (artifact: `api-server`, runs at `/api`)
- **Database**: PostgreSQL + Drizzle ORM (lib: `@workspace/db`)
- **API Client**: Auto-generated from OpenAPI spec (`lib/api-spec`) via Orval — React Query hooks

## Portals & Demo Accounts

All passwords: `password`

| Role | Email | Access |
|---|---|---|
| Admin | admin@annotateiq.com | Full platform management |
| Annotator | annotator@annotateiq.com | Task queue + annotation workspace |
| Reviewer | reviewer@annotateiq.com | Review queue |
| Client | client@annotateiq.com | Project status portal |

## Design System

- **Font**: Poppins (Google Fonts)
- **Colors**: Primary `#7C3AED` (violet), Page BG `#09071A`, Card BG `#120E22`, Elevated `#1C1730`
- **Primary hover**: `#6D28D9`, Accent text: `#A78BFA`

## Features Built

### Admin Portal
- **Dashboard**: Summary stats, SLA chart, activity feed
- **Projects**: Create/manage annotation projects with label classes + guidelines
- **Tasks**: Full task queue with assign/approve/reject + Smart Queue (Active Learning sort)
- **Dispute Chat**: Threaded comments on rejected tasks between admin and annotator
- **Clients**: Client company management with linked projects
- **Workforce**: Annotator performance dashboard
- **Exports**: Dataset export in COCO / Pascal VOC / YOLO formats
- **Audit Log**: Immutable trail of all platform mutations at `/audit`
- **Webhooks**: Configure POST endpoints for task/project events at `/webhooks`
- **Platform Settings**: White-label branding (logo, name, color) + AI GPU config at `/settings`
- **Command Palette**: Cmd+K global search/navigation

### Annotator Workspace
- **Canvas**: SVG overlay with Bounding Box, Polygon, Polyline, Keypoint, Segmentation tools
- **AI Auto-Segment**: Mock AI box generation (ready for GPU)
- **Pre-Annotation**: GPU stub via `POST /api/tasks/:id/pre-annotate` (connects to inference service)
- **Auto-QA**: Validates annotations before submit (size, count checks)
- **Label Propagation**: Auto-suggests label after 3 consecutive same-class annotations
- **Keyboard Shortcuts**: B/P/L/K/S/A/R + 1-9 for label selection
- **Dispute Chat**: Reply to reviewer rejection notes in workspace
- **Flag**: Mark tasks as problematic with reason selection

### Client Portal
- Project overview with progress tracking
- Image dataset upload (drag-drop, ZIP, URL list, CSV)
- 4-tab upload interface

## Database Schema

Tables: `users`, `clients`, `projects`, `label_classes`, `tasks`, `annotations`, `exports`, `activity_events`, `task_comments`, `webhooks`, `webhook_deliveries`, `audit_logs`, `platform_settings`

## API Routes

### Tasks
- `GET/POST /api/tasks` — list & create
- `GET /api/tasks/:id` — get with label classes + guidelines
- `POST /api/tasks/:id/submit` — submit + fire webhook + audit log
- `POST /api/tasks/:id/approve` — approve + fire webhook + audit log
- `POST /api/tasks/:id/reject` — reject + fire webhook + audit log
- `POST /api/tasks/:id/pre-annotate` — GPU inference stub
- `GET/POST /api/tasks/:id/comments` — dispute thread

### System
- `GET/PATCH /api/settings` — platform settings
- `GET /api/audit-logs` — immutable audit trail
- `GET/POST/PATCH/DELETE /api/webhooks` — webhook management
- `GET /api/webhooks/:id/deliveries` — delivery log

## Key Patterns

- **Orval codegen**: All mutations wrap body in `{ data: <body> }`. ID-only mutations (approveTask, submitTask) do NOT use data wrapper.
- **Auth**: SHA-256 hash, token stored as `auth_token` in localStorage, user data as `auth_user`
- **Webhook firing**: Non-blocking (`fireWebhook(...).catch(() => {})`) to avoid blocking API responses
- **Smart Queue**: Client-side sort by rejection/pending/flagged/submitted priority score

## GPU / AI Integration

Pre-annotation endpoint (`POST /api/tasks/:id/pre-annotate`) accepts:
- `model`: `"yolov8"` | `"sam2"` | `"paddleocr"`
- `inferenceUrl`: Your GPU inference service URL

When `inferenceUrl` is provided, it POSTs `{ image_url, model }` and expects back bounding box predictions. Configure in Platform Settings.
