# rifcrm-web

RifCRM frontend: React 19, TypeScript, Vite, Material UI, TanStack Query, React Hook Form with Yup, and Axios.

What each phase delivered is in `CHANGELOG.md`. Working notes for contributors and coding agents (commands, conventions, gotchas) are in `CLAUDE.md`.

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
  pages/settings/ Settings page (/settings), its side navigation and search, and the list of administration sections (sections.tsx)
  pages/admin/apiApps/ API apps list and page, app dialog, scope picker, one-time secret dialog (Phases 10–11)
  pages/oauth/  consent page for apps acting for a person (Phase 11)
  pages/admin/  users, roles & permission matrix, reporting hierarchy, organization, audit log, module builder
  pages/automation/ workflows, saved actions, email templates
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
  - **Layout:** a layout picker with the standard layout and the custom layouts (Phase 5, `LayoutsTab`). `SectionsDesigner` drags fields within and across sections with `@dnd-kit` (pointer or keyboard: focus a handle, then Space and the arrow keys). Up and down buttons do the same without dragging. You can add, rename, reorder and remove sections. *Preview* renders the real form inputs.
  - **Settings:** names, icon, the fields that make up the record title, enable/disable, and delete. Delete asks you to type the module's API name to confirm.
- Each change invalidates `['modules']` (navigation and forms), `['builder']` and the role permission catalog. The role editor lists custom modules under *Custom modules*.
- `builder.ts` holds the pure helpers (name suggestions, options form ↔ payload, layout moves and checks) and is unit tested.

## Notifications, reports and mobile (Phase 4)

- **Notifications:** `NotificationBell` sits in the top bar. It polls `/notifications/unread-count` every 30 s (WebSocket push is deferred) and opens a popover with *Unread* / *All* tabs. Opening a notification marks it read and navigates to its link. *Mark all read* clears the badge. Users turn email copies on or off from *My profile*.
- **Reports** (`/reports`, needs `reports:read`; code in `src/pages/reports/`):
  - Period presets and custom dates, all in UTC, plus the *Group by* interval. Everything is kept in the URL.
  - KPI tiles, the trend, and the team table, with users indented by hierarchy depth and a total row.
  - *Export CSV* (needs `reports:export`).
  - An *Organization* scope toggle, shown only with `view_all` on leads, opportunities, tasks and activities.
  - The trend is four small single-series column charts, each with its own scale, plus a *Show as table* view. Each bar has a hover tooltip, and each chart has an accessible label.
- **Custom reports** (Phase 8): `/reports` lists the built-in team report (`/reports/team`) and custom reports; `/reports/new`, `/reports/:id` and `/reports/:id/edit` are the builder and the report view. Code in `src/pages/reports/custom/`, hooks in `src/api/customReports.ts`.
- **Custom dashboards** (Phase 9): picked with the selector at the top of the Dashboard page (`/` is *Home*); a custom dashboard is `/dashboards/:id` (with `?edit=1`), drill-down at `/dashboards/:id/widgets/:widgetId/records`. Code in `src/pages/dashboards/` (charts in `charts/`), hooks in `src/api/dashboards.ts`.
- **Dashboard:** with `reports:read` it adds *My team this month* (shown only when someone reports to you) and *Recent activity* (changes by you and your team).
- **Mobile:**
  - The main area has `min-width: 0`, so wide tables scroll inside their card instead of widening the page. Every page was checked at 390 px.
  - Table containers are positioned, so visually hidden labels can't overflow.
  - Form dialogs are full screen below 600 px (`useFullScreenDialog`), and smaller dialogs get 16 px margins.
  - KPI and count grids use `minmax(0, 1fr)`.

## Layouts and list views (Phase 5)

- **Filter by field:** *Add filter* on every list opens `FilterFields` (field → operator → a value input for the type). Filters are `field[op]=value` URL params, shown as readable chips that can be edited or removed. The logic is in `crm/filters.ts`.
- **List views:** the *View* selector (with *New view…*), the ⋮ menu of the active view and `ViewDialog` (columns, criteria, sort, access) are in `crm/`, and the hooks in `api/views.ts`. The active view is `?view=` and the last one used per module is kept in `localStorage`. The API applies the view's criteria, so exports match the list.
- **Custom layouts:** the *Layout* tab in the module builder (`LayoutsTab.tsx`) lists the standard layout and custom layouts. A custom layout has a name, description and assigned roles, a sections designer with removable fields, an *Add fields* palette (from all fields or another layout, plus *New field*) and a preview. Forms and detail pages render the sections of the user's layout from `GET /modules`.

## Automation (Phase 6)

*Settings → Automation* (`/settings/automation`, needs `automation:read`). The code is in `src/pages/automation/` and the hooks in `src/api/automation.ts`.

- **Workflows tab:** each workflow's trigger and actions in plain words, its last run, and an *Active* switch.
- **Workflow editor:**
  - **When**, **Only if** and **Then** sections. Criteria reuse `FilterFields`, without *Me*. Field update and email steps pick a saved action with `SavedActionPicker` (which can also create or edit one); record creation uses `CreateRecordEditor`. Fixed values use `ValueInput` (one input per field type).
  - Saved workflows add *Run history* and *Test* (a dry run through the API).
- **Field updates and Email notifications tabs** (`SavedActions.tsx`): reusable actions shared by a module's workflows, edited in `SavedActionDialog` with the editors from `ActionEditors.tsx`.
- **Email templates tab:** a template dialog with merge-field insertion and a live API-rendered preview in a sandboxed iframe.

## Blueprints (Phase 21)

*Settings → Blueprints* (`/settings/blueprints`, needs `blueprints:read`). The code is in `src/pages/blueprints/` and the hooks in `src/api/blueprints.ts` and `src/api/notes.ts`.

- **List and create** (`BlueprintsPage.tsx`): module, layout and a single-select picklist of that layout.
- **Designer** (`BlueprintPage.tsx`): the canvas (`BlueprintCanvas.tsx`, React Flow, lazy) with a palette of the field's values, or the *List* view (keyboard, and the only view on phones); `TransitionPanel.tsx` edits a transition's Before, During and After (reusing the workflow action editors); `CriteriaEditor.tsx` wraps `FilterFields`; `BlueprintRuns.tsx` is the run history.
- **Record page:** `crm/BlueprintBar.tsx` (bar, During dialog, flow dialog, history card), `crm/NotesCard.tsx`, `crm/ChangeLayoutDialog.tsx`; the edit form gets the locked fields as `lockedFields`.

## Wizards (Phase 22)

*Settings → Wizards* (`/settings/wizards`, needs `wizards:read`). The code is in `src/pages/wizards/` and the hooks in `src/api/wizards.ts`.

- **List and create** (`WizardsPage.tsx`): module, layout and roles; switched on and off from the list.
- **Builder** (`WizardPage.tsx`): screens, the screen editor (`SectionsDesigner` from the layout designer), the layout's fields, wizard details, `ScreenButtons.tsx` for standard and custom buttons, preview.
- **Record forms:** `crm/RecordFormDialog.tsx` opens `crm/RecordWizardDialog.tsx` when the person has a wizard for the module, otherwise the one-page form; `crm/DraftsDialog.tsx` lists the person's drafts from the list page.

## Layout rules and validation rules (Phase 23)

*Settings → Customization → Layout rules* (`/settings/layout-rules`) and *Validation rules* (`/settings/validation-rules`), both with `automation:read`. The code is in `src/pages/rules/` and the hooks in `src/api/rules.ts`.

- **Pages:** `LayoutRulesPage.tsx` (branches with `CriteriaEditor`, fields and sections to show, fields to require) and `ValidationRulesPage.tsx` (checks, conditions, message); `ProblemList.tsx` shows the API's reasons.
- **Forms:** `crm/rules.ts` evaluates the module's `layoutRules` and `validationRules` (from `GET /modules`) as the API does: `useLayoutRules` gives the hidden and required fields, `withRules` wraps the form's resolver. Used by `RecordFormDialog`, `RecordWizardDialog` (skipped screens) and `RecordDetailPage`.

## Assignment rules (Phase 24)

*Settings → Automation → Assignment rules* (`/settings/automation?tab=assignment`, `automation:read`), with rule pages at `/settings/automation/assignment-rules/:id`. The code is in `src/pages/automation/AssignmentRulesTab.tsx` and `AssignmentRulePage.tsx`, the hooks in `src/api/assignment.ts`.

- **Pages:** the list (one active rule per module, switching another on asks first) and the rule page with entries (conditions with `CriteriaEditor`, a pool of users and roles), who is next, *Start over* and the history.
- **Forms:** `crm/OwnerField.tsx` shows *Assigned by the rules* on new records of a module whose definition has an `assignmentRule`, and `createdMessage` names the owner chosen. Used by `RecordFormDialog` and `RecordWizardDialog`.
- **Bulk:** *Assign with rules* on list pages calls `POST /{module}/bulk-assign`.

## API apps (Phases 10 and 11)

*Settings → Integrations → API apps* (`/settings/api-apps`, needs `api_apps:read`) lets admins connect other software to the REST API (RifCRM v2, `../docs/spec-v2.md`). The code is in `src/pages/admin/apiApps/` and the hooks in `src/api/apiApps.ts`.

- **List:** each app's status, role, scopes and last use. A warning shows when API access is turned off for the organization.
- **New app** (`ApiAppDialog`): name, description, role, requests per minute and scopes (`ScopePicker`: one row per resource and module, *Full access* for `*`). The client ID and secret are then shown once (`SecretDialog`, with copy buttons).
- **App page** (`/settings/api-apps/:id`): Active switch and active token count; client ID, token endpoint and secrets (new secret up to 2, revoke); role, app user, rate limit and scopes; last use, a link to the app's audit entries and *Revoke all tokens*; a `curl` quick start; *Delete app*.
- **Types** (Phase 11): *Server* apps act as their app user and, with redirect URIs, for people who approve them; *Browser / mobile* apps have no secret or role, act only for people, and list redirect URIs and allowed origins. The app page adds a *Sign-in* card and *People who approved it* (revoke one person's access).
- **Consent page** (`/oauth/authorize`, Phase 11): where apps send people. After sign-in it shows the app, the requested access in plain words and *Allow* / *Deny*, then sends the browser back to the app. Access approved before is not asked again.
- **Functions** (Phase 18): *Settings → Functions* (also a tab of Automation) lists the organization's functions; each function's page has the code editor (Monaco, with autocomplete for the context and the organization's modules), tests on a record, settings and secrets, versions and the run history. Each function has a category chosen when it's created: *Automation* (run by workflows' *Run a function* action and by a button on its module's record pages), *Scheduled* (its schedule) or *API (FaaS)* (an endpoint for API apps); the trigger tab shows only its own.
- **Client SDKs** (Phases 14 and 15): each API app's *Quick start* switches between curl, the Node.js SDK and the Python SDK, with the app's client ID and the API's address filled in; the API reference lists the SDKs and their status.
- **Webhooks** (Phase 13): *Settings → Webhooks* (`/settings/webhooks`) lists general webhooks and those of server apps. The editor (`/settings/webhooks/new`, `/:id/edit`) sets events, modules, criteria, the standard event or custom parameters, and custom headers. Each webhook's page (`/settings/webhooks/:id`) shows its settings and the delivery log with the body sent and *Resend*. A server app's page lists its webhooks.
- **Usage and reference** (Phase 12): each app's page shows its usage over 30 days (chart or table, and the last calls). *API reference* (`/settings/api-apps/reference`) lists every endpoint apps can call, from the API's OpenAPI document, with the organization's modules and fields.
- **Profile → Connected apps** (Phase 11): the apps a person approved, with *Remove*.
- **Elsewhere:** *Settings → Organization* has the *API access* switch; app users carry an *App* label in *Users* and link to their app instead of the actions menu; the audit log shows *via \<app\>* and filters by app (`?appId=`).

## Security headers

Production builds (`npm run build`) add a Content-Security-Policy meta tag (see `CSP` in `vite.config.ts`):

```text
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:;
font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'
```

`style-src 'unsafe-inline'` is needed because MUI/Emotion inject `<style>` tags. The SPA calls the API same-origin (`/api`, `/uploads`), so the static host or reverse proxy must route those paths to the API. Some headers can't be set from a meta tag, so the host should send them:

```text
Content-Security-Policy: frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

The API's `WEB_ORIGIN` must equal the SPA's public origin. CORS and the refresh-cookie origin check both rely on it.

