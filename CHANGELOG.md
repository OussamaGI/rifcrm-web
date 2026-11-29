# Changelog: rifcrm-web

One section per phase, newest first. Requirements are in `../AGENTS.md` and the structure in `README.md`.

## Phase 4: Integration and polish (2026-11-29)

- **Reports page** (`/reports`, needs `reports:read`):
  - period presets and custom UTC dates, plus day, week or month grouping, all kept in the URL;
  - KPI tiles;
  - four small trend charts drawn in SVG, with a *Show as table* view;
  - the team table, indented by hierarchy, with totals;
  - *Export CSV* (needs `reports:export`);
  - an *Organization* toggle, shown only with `view_all`.
- **Notification bell:**
  - the unread count is polled every 30 s;
  - a popover with *Unread* / *All* tabs;
  - opening a notification marks it read and navigates to it;
  - *Mark all read*.
- **Dashboard:** *My team this month* (shown only when someone reports to you) and *Recent activity*.
- **Profile:** an email-notification toggle that updates immediately and reverts if saving fails.
- **Mobile pass:**
  - The main area has `min-width: 0`, a fix that predates this phase: wide tables used to widen the whole page.
  - Table containers are positioned.
  - Form dialogs are full screen under 600 px, and other dialogs get 16 px margins.
  - Grids use `minmax(0, 1fr)`.
  - All pages fit a 390 px screen.
- **Security:** production builds add a Content-Security-Policy meta tag and a referrer policy. The web README lists the headers the static host must send.
- **Shared helpers:** `utils/money.ts`, `useFullScreenDialog`, `timeAgo`.

## Phase 3: Module builder (2026-11-29)

- **Modules & Fields** (`/settings/modules`):
  - a module list with an enable switch;
  - a create dialog that suggests names, with an icon picker.
- **Module builder page,** with tabs:
  - **Fields:** a field dialog with type-specific options and default values. Standard fields only allow presentation changes.
  - **Layout:** a drag-and-drop designer (`@dnd-kit`, keyboard accessible) with section management and a live preview.
  - **Settings:** title fields, enable/disable, and delete confirmed by typing the API name.
- **Role editor:** labels now come from the API catalog, and a new *Custom modules* group appears.
- **Forms:** date min/max now feeds both form validation and the date inputs.

## Phase 2: Standard modules (2026-11-29)

- **Generated pages:** list, detail and form pages are built from module metadata (`src/crm/`), so custom modules need no new code.
- **List page:**
  - search, quick filters and All / Mine / My team scope;
  - sorting and pagination, all kept in the URL;
  - bulk assign and delete;
  - CSV import with a preview, and export.
- **Detail page:** fields by section, related records with quick-add, and lead conversion.
- **Dashboard:** counts per module, my open tasks, and the open pipeline by stage.

## Phase 1: User management (2026-11-28)

- **Auth pages:** login, register, email verification, forgot and reset password, accept invite.
- **Session:** the access token is held in memory, with a single-flight refresh on `401`.
- **Admin pages:**
  - users (invite, edit, deactivate, export);
  - roles with a permission matrix and inheritance;
  - reporting hierarchy, organization and audit log.
- **Profile** with avatar upload and password change. Navigation and actions follow the user's permissions.
