# Changelog: rifcrm-web

One section per phase, newest first. Requirements are in `../AGENTS.md` and the structure in `README.md`.

## Phase 5: Layouts and list views (2026-12-01)

- **Filter by field (UX-19)** on every list:
  - *Add filter* opens a field, operator and value editor. The value input matches the field type: text, number, date, date and time, picklist values, yes/no, a user picker with *Me*, or a record picker.
  - Active filters are readable chips (*Lead Status is any of New, Contacted*); select one to edit it. Filters stay in the URL.
  - A quick-filter dropdown shows its value only when it is a single option; anything else becomes a chip.
- **List views (UX-18):**
  - A *View* selector lists *All …*, *My views* and *Shared with me* (with the owner's name). The active view is in the URL (`?view=`), and the last one used per module is remembered in `localStorage`.
  - *New view…* at the bottom of the *View* selector creates a view prefilled with the columns, filters and sort on screen. While a view is selected, a ⋮ menu offers *Save as new view…*, *Edit view…* and *Delete view*.
  - `ViewDialog` sets the name, description, ordered columns, criteria (the same filter editor), sort, and access: only me, everyone, or specific roles. Sharing needs `list_views:create`.
  - A view's columns replace the default ones, and its criteria show as outlined chips that can't be removed.
- **Custom layouts (UX-17)** in the module builder's *Layout* tab:
  - A layout picker (standard layout first) and *New layout* (start from the required fields only or from a copy of any layout).
  - The editor has name, description and assigned roles (it shows which roles another layout uses), the drag-and-drop sections designer with a remove button per field (required fields stay), and a preview.
  - The *Add fields* palette lists the fields missing from the layout, from all fields or from another layout, one at a time or all at once, and *New field* creates a field and places it in the layout.
- **Forms and detail pages** show only the fields of the user's layout.
- **Shared pieces:** `crm/filters.ts`, `crm/FilterFields.tsx`, `crm/columns.ts`, `crm/ViewDialog.tsx`, `api/views.ts`, and `SectionsDesigner` split out of `LayoutDesigner`.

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
