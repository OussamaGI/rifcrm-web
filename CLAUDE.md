# rifcrm-web: working notes

React 19, TypeScript, Vite 6, MUI 9, TanStack Query 5, React Hook Form + Yup, Axios and React Router 7. The tests use Vitest 3 and Testing Library. The shared rules are in `../CLAUDE.md`, the structure and features in `README.md`, and history in `CHANGELOG.md`.

## Current status

- **Phases 1 to 15, 18, 19 and 21 to 24 are done.** This covers auth and admin pages, metadata-driven module pages, the module builder, reports, the notification bell, dashboard widgets, the mobile pass, filter by field, list views and custom layouts (Phase 5), the automation pages with reusable field updates and email notifications (Phase 6), the Settings page behind the top-bar gear (Phase 7), custom reports with relative date filters (Phase 8), custom dashboards with eleven widget types and drill-down (Phase 9), the API apps pages of RifCRM v2 (Phase 10), the consent page, connected apps and browser / mobile apps (Phase 11), app usage and the API reference page (Phase 12), and webhooks: general ones and those of server apps, with criteria, custom parameters, custom headers and a delivery log (Phase 13). Phase 14 added SDK code to each app's quick start and an SDK section to the API reference; Phase 15 added the Python SDK to both. Phase 18 (v3) added functions: a Functions tab under Automation, the function page with the Monaco code editor, tests, versions and runs, and the Run a function workflow action; Phase 19 added their schedules, record buttons and API endpoints (Triggers tab, buttons on record pages). **Phase 20 (UI/UX, from Figma designs) is in progress:** the Settings page redesign, the Settings side navigation with search, and Functions under Integrations are done (UX-21 to UX-23). **Phase 21** added blueprints: the designer under *Settings → Blueprints* (`pages/blueprints/`, a full-page React Flow canvas, tables on phones, switched on and off from the list), the blueprint bar and history on record pages, record notes and the record's layout. **Phase 22** added wizards: the builder under *Settings → Wizards* (`pages/wizards/`, full page), the record wizard that replaces the one-page form for people who have one (`crm/RecordWizardDialog.tsx`) and drafts on the list page. **Phase 23** added layout rules and validation rules: their pages under *Settings → Customization* (`pages/rules/`) and their effect on forms, wizards and record pages (`crm/rules.ts`). **Phase 24** added assignment rules: a tab and rule pages under *Settings → Automation* (`pages/automation/AssignmentRules*.tsx`), *Assigned by the rules* in record forms (`crm/OwnerField.tsx`), the bulk and workflow *Assign with rules*. See `CHANGELOG.md`.
- **Tests:** 173 passing across 25 files. The build succeeds with a CSP meta tag.
- **Next:** the next Phase 20 design, then the PHP SDK (Phase 16): when it ships, mark it available in `pages/admin/apiApps/sdks.tsx`, add its quick start code and its example on the reference page, and change the *coming* note under the quick start.

## Commands

```bash
npm run dev           # :5173, proxies /api and /uploads to :4000 (start the API first)
npm test              # vitest run
npx vitest run src/test/phase4.test.tsx -t "bell"
npm run typecheck     # tsc -b
npm run build         # tsc -b && vite build (adds the CSP meta tag)
npx vite preview --port 4173   # serve the build; checks CSP for real
```

There is no ESLint config. `tsc -b` and the tests are the gate.

## Layout

```text
src/App.tsx               routes: lazy pages wrapped in <RequirePermission permission="…">; /:module and /:module/:id last
src/api/                  client.ts (axios, in-memory token, single-flight refresh), types.ts (mirrors API shapes), hooks per area
src/auth/                 AuthContext (user, can(), reloadUser), guards
src/components/           AppLayout (drawer + top bar with bell and Settings gear), NotificationBell, RedirectTo, Notifier (useNotify), ConfirmDialog, PageHeader, useFullScreenDialog
src/crm/                  metadata-driven module pages: list, detail, form dialog, field inputs/values, import, lead conversion
src/pages/settings/       Settings page, SettingsSectionLayout (breadcrumb), SettingsNav (side navigation), SettingsSearch, sections.tsx (every admin page, grouped, with its permission and searchable features)
src/pages/admin/          users, roles, hierarchy, organization, audit log; modules/ = module builder; apiApps/ = API apps (Phases 10–12); webhooks/ = webhooks list, editor and page (Phase 13)
src/pages/oauth/          consent page of API apps (/oauth/authorize, outside AppLayout); leave.ts sends the browser to the app
src/pages/ConnectedAppsCard.tsx  Profile → Connected apps
src/pages/reports/        Reports home, team report (/reports/team), trend charts, date-range presets; custom/ = report builder, report view, result tables
src/pages/dashboards/     custom dashboards: DashboardSwitcher (selector on / and /dashboards/:id), dashboard page, widget editor, drill-down page, widgetMeta.ts (needs per type); charts/ = SVG charts and table widgets
src/pages/blueprints/     blueprint list, designer (React Flow canvas; tables on phones), transition panel, criteria editor, run history
src/pages/rules/          layout rules and validation rules pages (Settings → Customization)
src/pages/automation/     Automation page (workflows, saved field updates and email notifications, email templates, assignment rules), workflow editor, action editors, assignment rule page
src/theme.ts              MUI theme (dialog margins on phones, positioned TableContainer)
src/test/                 *.test.ts(x); fixtures/ hold captured API responses
```

## Conventions

- **Server state** lives only in TanStack Query. Query keys:
  - `['modules']` (module definitions, cached 5 min);
  - `['records', module, …]`;
  - `['builder', …]`;
  - `['roles', 'catalog']`;
  - `['notifications', …]`;
  - `['reports', …]` (custom reports under `['reports', 'custom', …]`);
  - `['dashboards', …]` (list, one, per-widget data keyed by the widget's JSON, preview, drill-down records);
  - `['views', module]` (list views);
  - `['builder', 'layouts', module]` (custom layouts);
  - `['automation', …]` (workflows, runs, templates; any change invalidates all of it);
  - `['assignment', …]` (`list` by filter, `one`, `history`, `usage`; changes also invalidate `['modules']`, which carries the active rule to forms);
  - `['rules', 'layout' | 'validation', filter]` (layout and validation rule lists; changes also invalidate `['modules']`, which carries the active rules to forms);
  - `['openapi']` (the OpenAPI document for the reference page);
  - `['api-apps', …]` (list, one, scopes, `grants` and `usage` per app; app changes also invalidate `['users']`, since each server app has an app user, and deleting one invalidates `['webhooks', 'list']`);
  - `['functions', …]` (`list`, `one`, `types`, `versions`, `runs`, `run`; changes also invalidate `['automation']`, whose workflow editor lists functions);
  - `['webhooks', …]` (`list` by app or all, `one`, `deliveries` per webhook; any change invalidates all of it except on delete, which spares the deleted webhook's own queries);
  - `['blueprints', …]` (`list` by filter, `one`, `runs`; changes also invalidate `['records']`, since the lock and the bar follow the blueprint); on records `['records', module, 'transitions' | 'blueprint-history' | 'notes', id, …]`;
  - `['connected-apps']` (the person's grants; revoking from either side invalidates both this and `['api-apps']`);
  - `['oauth', 'authorize', search]` (the consent request: never retried or refetched, since it leads to a one-time code).

  After a mutation, invalidate the keys whose data it changes. A record change invalidates all `['records']`.
- **Page state that should survive a reload or be shareable** (filters, sort, tabs, report range) goes in the URL with `useSearchParams`, not `useState`.
- **Forms** use React Hook Form with `yupResolver`. Mirror the server's rules in Yup, but the server stays the authority. Show `errorMessage(err)` from `api/client.ts` in a toast (`useNotify`) or a form alert.
- **Permissions.** Gate UI with `useAuth().can('resource:action')`, routes with `RequirePermission`, and nav items with the `permission` field in `AppLayout`.
- **Full-page views.** Addresses matching `FULL_PAGE` in `components/AppLayout.tsx` (today the blueprint designer, `/settings/blueprints/:id`, and the wizard builder, `/settings/wizards/:id`) don't pin the side navigation: the page gets the full width and the ☰ button opens the navigation, as on phones.
- **Administration pages** live under `/settings/<section>`, not in the side navigation. A new one needs an entry in `pages/settings/sections.tsx` (label, description, icon, permission, and the `features` people may search for) and a route inside `SettingsSectionLayout` in `App.tsx`; the card, the Settings side navigation and its search, the gear's visibility and the breadcrumb follow from that. If you move a page, keep a redirect from its old address.
- **API types.** When the API changes a response, update `src/api/types.ts` in the same phase.
- **Mobile.**
  - Grids use `minmax(0, 1fr)`.
  - Wide tables sit in a `TableContainer`.
  - Form dialogs use `fullScreen={useFullScreenDialog()}`.
  - Check every new page at 390 px: `document.documentElement.scrollWidth` must be 390.
- **Accessibility.** Give tables, lists, charts (`role="img"`) and toggle groups an `aria-label`. Tests query by role and name, so labels double as test hooks.
- **Filters** go through `crm/filters.ts`: `filtersFromParams` / `filterParamKey` for the URL, `draftToFilter` / `filterToDraft` for editors, `describeFilter` for chips. Operators per field type live in `operatorsFor` and must match what the API's `records.query.ts` accepts.
- **Layouts.** Forms and detail pages render `module.sections`, which already follow the user's layout. Never iterate `module.fields` to build a form: fields outside the layout would appear (or block saving if required).
- **Server-rendered HTML** (email previews) is shown only in an `<iframe sandbox="" srcDoc=…>`, never with `dangerouslySetInnerHTML`.
- **Report rules** in `pages/reports/custom/helpers.ts` (related-module candidates, groupable and summable types, sums refused with a child) mirror `rifcrm-api/src/modules/reports/custom/definition.ts`. Change both together.
- **SDK list** in `pages/admin/apiApps/sdks.tsx` (`SDKS`) mirrors the table in `../docs/developer-guide.md` §9. When an SDK ships (Phases 15 to 17), mark it available in both and add its quick start code.
- **Webhook rules** in `pages/admin/webhooks/helpers.ts` (`SYSTEM_PARAM_FIELDS`, reserved headers, URL rules) mirror `rifcrm-api/src/modules/webhooks/params.ts` and `webhooks.service.ts`. Change both together.
- **Layout and validation rules** in `crm/rules.ts` (conditions, relative periods, `evaluateLayout`, checks, `ruleErrors`) and `checkOpsFor` in `pages/rules/ValidationRulesPage.tsx` mirror `rifcrm-api/src/modules/rules/conditions.ts` and `definitions.ts`. Change both together. Forms get the rules from the module definition (`layoutRules`, `validationRules`), so rule changes invalidate `['modules']` as well as `['rules']`.
- **Automation rules** in `pages/automation/helpers.ts` (`compatible`, required mappings) mirror `rifcrm-api/src/modules/automation/definitions.ts`. Change both together.
- **Charts** are hand-written SVG; there is no chart library. Team report trends are in `pages/reports/TrendCharts.tsx`; dashboard charts are in `pages/dashboards/charts/`. Use the palette in `charts/shared.tsx` (`SERIES` in fixed order, `SEQUENTIAL`, `ORDINAL`; checked with the data-viz validator): never cycle colours or invent a ninth, fold into *Other*. Every chart needs a hover tooltip per mark, a legend for two or more series and a table view. Never a second y-axis.
- **Widget shapes** in `pages/dashboards/widgetMeta.ts` (`TYPE_META`) mirror `SHAPE` in `rifcrm-api/src/modules/dashboards/widgets.ts`. Change both together.
- **Tests** mock `../api/client` (route by URL) and `../auth/AuthContext`, then render with a `QueryClient` (`retry: false`), `NotifierProvider` and `MemoryRouter`. See `ModuleBuilder.test.tsx` and `phase4.test.tsx`.

## Gotchas

- **Monaco** (`components/CodeEditor.tsx`) is bundled, not loaded from a CDN, so the CSP stays same-origin; its workers come from `?worker` imports. Only lazy-loaded pages may import it (it is about 1 MB gzipped, plus the TypeScript worker). Tests mock `../components/CodeEditor` with a text area: Monaco doesn't run in jsdom. `package.json` overrides `dompurify` (Monaco's own pin had a known vulnerability); revisit when upgrading Monaco.
- **React Flow** (`@xyflow/react`) is used only by `pages/blueprints/BlueprintCanvas.tsx`, which is lazy-loaded (its own ~64 KB gzipped chunk, CSS included); import it only through `lazy()`, and take plain helpers (`autoLayout`, `isCommon`, `describeFrom`, `STATE_DRAG_TYPE`) from `pages/blueprints/flow.ts`, so React Flow loads only with a canvas. jsdom can't lay it out, so tests mock `../pages/blueprints/BlueprintCanvas`. `fitView` is capped at zoom 1, or a single state fills the canvas.
- **Record layout vs. viewer layout.** A record's `layout` (UX-24) decides its blueprints, while forms show the viewer's layout. A record created by someone with a custom layout belongs to that layout, so a blueprint on the standard layout doesn't apply to it until it is moved.
- **Record forms go through `RecordFormDialog`.** It asks for the person's wizard (`useMyWizard`) and renders `RecordWizardDialog` or the one-page form (`OnePageFormDialog`); it renders nothing until that answer arrives. Open record forms only through it, and test mocks of pages with record forms answer `/modules/:name/wizard` (`{ wizard: null }` by default, which the catch-all `{ data: [] }` also gives).
- **Owners of new records.** Record forms send no `ownerId` while *Assigned by the rules* is on (`OwnerField`), so the API's assignment rule chooses. `POST /{module}` can then answer `{ id, module, visible: false, owner }` when the creator can't see the new owner's records: don't open or link that record (`onSaved` is skipped).
- **Changing functions needs the Admin role** (`can('*')`, `useIsAdmin` in `pages/automation/FunctionsTab.tsx`); `functions:read` only shows them.

- **MUI 9 roles.** `Switch` has role `switch`, not `checkbox`. Text that appears both in a table header and in a card needs a `selector` in `getByText`.
- **Hidden labels.** A visually hidden (`sr-only`, absolutely positioned) label inside a scrolling table used to widen the page. `MuiTableContainer` is `position: relative` in the theme for this reason, so keep it.
- **CSP.** The production CSP allows only same-origin scripts and connections. Styles allow `'unsafe-inline'` for Emotion. New external resources (fonts, CDNs, a separate API origin) need `CSP` in `vite.config.ts` updated.
- **Vite dependency re-optimization.** The first time the dev server sees a new `@mui/icons-material/...` import, it re-bundles dependencies and reloads the page. An open browser session can then throw "Invalid hook call". Reload the page; it isn't an app bug.
- **Secrets are shown once.** The API returns a client secret only in the response that creates it. Keep it in component state for the `SecretDialog`; never write it into a query's cache (`setQueryData`), the URL or storage.
- **App users** (`User.isApp`) appear wherever users are listed. Leave them out of pickers that mean people (manager); keep them in owner pickers.
- **Back after sign-in.** `RequireAuth` puts the page in `location.state.from`; both `LoginPage` and `GuestOnly` send people there after sign-in. Keep them in step, or deep links (such as an app's consent page) land on `/`.
- **API reference reads the API's document.** `ApiReferencePage` renders whatever `/openapi.json` returns; endpoints, parameters and addresses come from there, so don't hard-code them in the page. Test mocks of server app pages must also answer `/webhooks` (the app's webhooks). Record operations are grouped by their `x-record-operation` and `x-module` markers; examples come from each operation's `example` and `x-example-path`. Test mocks of pages that show an app must also answer `/api-apps/:id/usage`.
- **Leaving the app.** Redirects to other sites (an app's redirect URI) go through `pages/oauth/leave.ts`; tests mock it instead of `window.location`. Never redirect to an address the API didn't return.
- **Session restore. The app restores the session by calling `/auth/refresh`, which the API rejects when the page's origin isn't `WEB_ORIGIN`. On `vite preview` (:4173) you have to sign in again.
