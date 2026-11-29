# rifcrm-web

RifCRM frontend: React 19, TypeScript, Vite, Material UI, TanStack Query, React Hook Form with Yup, and Axios.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173 (proxies /api and /uploads to the API on :4000)
```

Start the API first (see `rifcrm-api/README.md`). With seeded data you can sign in as `admin@demo.local` / `Password123!`.

| Script              | Purpose                        |
|---------------------|--------------------------------|
| `npm run dev`       | Dev server with HMR            |
| `npm run build`     | Type-check and production build |
| `npm test`          | Component and unit tests (Vitest + Testing Library) |

## Structure

```
src/
  api/          axios client (token + refresh interceptors), shared types, TanStack Query hooks
  auth/         AuthContext (session state), route guards, <Can permission="…"> helper
  components/   layout, dialogs, avatars, password field and checklist, toasts
  pages/auth/   login, register, verify email, forgot/reset password, accept invite
  pages/admin/  users, roles & permission matrix, reporting hierarchy, organization, audit log
  utils/        permission matching, validation schemas
```

## Session handling

- The access token lives in memory only. The refresh token is an httpOnly cookie that scripts can't read.
- On page load the app refreshes silently to restore the session.
- On a `401` the Axios interceptor refreshes once and retries the request. Concurrent refreshes share one request.
- Navigation and actions are hidden when the user lacks the permission. The server enforces every check regardless.

## CRM modules (Phase 2)

Module pages are generated from the metadata returned by `GET /api/v1/modules`. No page is hand-written per module, so custom modules render without new code.

- `src/crm/ModulePage.tsx` resolves `/:module` and `/:module/:id`. The fixed admin routes take precedence.
- `RecordListPage` keeps search, quick filters, scope (All / Mine / My team), sorting, paging and field filters in the URL. It also handles bulk owner assignment and deletion, CSV import (preview first) and export.
- `RecordDetailPage` shows the fields by section, record info and related records with quick-add, plus edit, delete and lead conversion.
- `RecordFormDialog` builds the form from the field definitions, with one input per field type and validation mirrored from the server. When editing, it sends only the fields that changed, so server rules such as "stage sets probability" still apply.

## Module builder (Phase 3)

*Modules & Fields* (`/settings/modules`, needs `modules:read`) manages every module's metadata. The code is in `src/pages/admin/modules/` and the hooks in `src/api/builder.ts`.

- `ModulesPage` lists modules with field and record counts, has an enable switch (custom modules only) and opens `ModuleCreateDialog`. That dialog suggests the singular and API names from the display name.
- `ModuleBuilderPage` has three tabs, and `?tab=` keeps the current one in the URL:
  - **Fields:** fields grouped by section. `FieldDialog` creates and edits them, showing only the settings that apply to the field type, plus a default-value input matching the type. API errors appear on the matching inputs. For standard fields, only the presentation settings can be edited.
  - **Layout:** `LayoutDesigner` drags fields within and across sections with `@dnd-kit` (pointer or keyboard: focus a handle, then Space and the arrow keys). Up and down buttons do the same without dragging. You can add, rename, reorder and remove sections. *Preview* renders the real form inputs.
  - **Settings:** names, icon, the fields that make up the record title, enable/disable, and delete. Delete asks you to type the module's API name to confirm.
- Each change invalidates `['modules']` (navigation and forms), `['builder']` and the role permission catalog. The role editor lists custom modules under *Custom modules*.
- `builder.ts` holds the pure helpers (name suggestions, options form ↔ payload, layout moves and checks) and is unit tested.
