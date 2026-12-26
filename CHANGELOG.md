# Changelog: rifcrm-web

One section per phase, newest first. Requirements are in `../AGENTS.md` and the structure in `README.md`.

## Phase 24: Assignment rules (2026-12-26)

Delivers the web side of AUT-21 to AUT-28 (`../docs/spec-assignment-rules.md`).

- **Settings → Automation → Assignment rules** (`pages/automation/AssignmentRulesTab.tsx`): a new tab listing each rule with its entries' summaries, module, assignments in the last 30 days and an *Active* switch (switching one on asks first, as it switches off the module's active rule), with search, module filter, duplicate and delete.
- **Rule page** (`AssignmentRulePage.tsx`, `/settings/automation/assignment-rules/:id`): name, description, module (fixed), *Active*; up to 10 entries in order, each with an optional name, conditions (`CriteriaEditor`, all or any) and a pool of users (in order, each with a pause switch) and roles; it refuses a catch-all before the last entry and warns when an earlier entry takes every record a later one would match (`unreachable`). Saved entries show who is next, the rotation (paused, inactive or without access) and their 30-day count, with *Start over*; a *History* view lists the assignments with counts per person.
- **Record forms** (`crm/OwnerField.tsx`): on new records of a module with an active rule (`assignmentRule` in the module definition), the one-page form and wizards show *Assigned by the rules* instead of the owner picker, and send no owner; turning it off lets people choose. The message names the owner the rules chose, and explains when the creator can't see the new record.
- **Elsewhere:** *Assign with rules* bulk action on list pages; the workflow action *Assign with rules* and *The assignment rules* as owner of *create a record* (workflows and blueprints); the Users, Roles and field-delete confirmations name the assignment rules concerned; the `assignment.unavailable` notification icon; Settings search features.
- **Tests:** `phase24.test.tsx`. 173 tests across 25 files.

## Phase 23: Layout rules and validation rules (2026-12-26)

Delivers the web side of AUT-11 to AUT-20, CMB-7 and CMB-10 (`../docs/spec-rules.md`).

- **Settings → Customization → Layout rules** (`pages/rules/LayoutRulesPage.tsx`): a list with summary, search, module filter, an *Active* switch per row, duplicate and delete; the editor picks the module, layout and field, then branches in order (conditions with the filter editor, all or any; fields and sections to show; fields to make required), full screen on phones.
- **Settings → Customization → Validation rules** (`pages/rules/ValidationRulesPage.tsx`): the same list with the rule's message; the editor picks the module and field, up to 5 checks (operators per field type, compared with a value, another field or today ± days), optional conditions and the error message.
- **Forms** (`crm/rules.ts`, mirroring the API's `modules/rules/`): the one-page form and wizards hide fields a layout rule controls until a branch shows them, mark required ones, and run the validation rules before saving (on create and every edit) with the rule's message; rules on fields the form doesn't show are left to the server. Wizard screens with nothing to show are skipped and marked *Not needed*. Record pages hide the hidden fields.
- **Elsewhere:** `FilterFields` and `CriteriaEditor` take `fieldsOnly` (no owner or record dates); the module builder's field and layout delete messages name the rules deleted or switched off; Settings search features for both pages.
- **Tests:** `phase23.test.tsx`. 166 tests across 24 files.

## Phase 22: Wizards (2026-12-25)

Delivers the web side of WIZ-1 to WIZ-12 (`../docs/spec-wizards.md`).

- **Settings → Customization → Wizards** (`pages/wizards/`): a list with search, module filter, an *Active* switch per row (activation problems listed above the table, and a *Not ready* hint on rows), duplicate and delete; a create dialog with module, layout (and the roles that use it) and roles.
- **Builder** (`WizardPage.tsx`, full page): screens list (add, rename, reorder, delete; not a screen a button goes to), the screen editor reusing the layout designer's `SectionsDesigner` (*Remove from screen*, required fields too), the layout's fields not on a screen or on other screens, wizard details with roles and *People can save drafts*, live checks, a warning when a chosen role uses another layout, an unsaved-changes guard and a preview. `ScreenButtons.tsx` relabels the standard buttons and edits up to 3 custom buttons with the transition colour picker.
- **Filling in** (`crm/RecordWizardDialog.tsx`): `RecordFormDialog` opens the person's wizard (`GET /modules/:name/wizard`) instead of the one-page form when there is one. A stepper (a bar on phones or past 5 screens), *Next* checks the screen, server errors go back to their screen, any screen reachable when editing, locked blueprint fields read-only, custom buttons (under *More* on phones), confirmation for function buttons, *Save as draft* and a leave dialog (keep editing, discard, save as draft).
- **Drafts** (`crm/DraftsDialog.tsx`): *Drafts (n)* on the list page (`?drafts=1`, the link of the expiry notification) to resume or delete; a draft without its wizard opens in the one-page form.
- **Elsewhere:** deleting a layout names the wizards it deletes; the bell shows draft expiry notices; `TransitionColor` takes a unique label id so several pickers can share a page.
- **Tests:** `phase22.test.tsx`. 158 tests across 23 files.

## Phase 21: Blueprints (2026-12-21)

Delivers the web side of UX-24, MOD-12 and BP-1 to BP-15 (`../docs/spec-blueprints.md`).

- **Settings → Customization → Blueprints** (`pages/blueprints/`): a list with module, layout, field, transitions, records and status, and a create dialog limited to the layout's single-select picklists. The designer page has tabs *Design*, *Settings* (name, description, criteria) and *Run history*.
- **Designer:** a React Flow canvas (`@xyflow/react`, lazy-loaded with the page as its own chunk): drag values from the palette or press **+**, draw arrows to add labelled transitions, common transitions from an *Any state* node, start states, record counts, auto layout and saved positions. A *List* view does the same with the keyboard and is the only view on phones. The transition panel (`TransitionPanel.tsx`) has *Before* (owner, users, roles, conditions), *During* (fields with required flags, note mode) and *After* (the workflow action editors plus a general webhook picker). Switching on lists the API's activation problems.
- **Record page:** a blueprint bar per active blueprint (state, transition buttons, *View flow*), the *During* dialog with field errors from the API, or a confirmation when nothing is asked; the locked field is read-only in the edit form; *Blueprint history*; a **Notes** section (`NotesCard.tsx`); the record's layout under *Record info* with *Change* (`ChangeLayoutDialog.tsx`, `modules:update`).
- **Transition colours:** transitions are blue by default; under the label, a row of colours (each readable with white text) and **+** for a custom one. The arrow and its label pill on the canvas, a dot in the phone list and the transition's button on records use it (`TransitionColor.tsx`, helpers in `flow.ts`).
- **Room for a transition:** selecting a transition hides the details card, and the transition's settings take the whole right column, as tall as the canvas; its **×** (*Close transition*), or clicking the canvas, brings the details back. States keep the two-card layout.
- **On and off from the list:** each row of *Settings → Blueprints* has an *Active* switch (people with `blueprints:update`); if the activation checks fail, the reasons are listed above the table. The blueprint page shows the status as a chip instead of a switch.
- **More room for the canvas:** no *Canvas / List* switch on wide screens (phones keep the tables) and no info line about who creates records in the layout (the warning when nobody does stays); *Auto layout* and the counts sit over the canvas's corner, and the right column is 400 px wide. The canvas is a labelled `group` (not `img`), and Enter or Space on a focused state or arrow opens its settings.
- **Blueprint page layout** from the Figma page *Blueprint Details*: the canvas on the left; on the right a details card (name, description, *Available states* to drag or add, *Criteria* in a dialog) above the selection card, whose *Before / During / After* tabs come right under the transition's label (*Before* now also holds where it goes: from, to, common). The *Design / Settings / Run history* tabs are gone: *Run history* is a button in the header, and unsaved changes show as a chip there.
- **Full-page designer:** on a blueprint's page the Settings navigation isn't pinned (the ☰ button opens it), so the page uses the full width, and the canvas fills the window's height with the side panel scrolling beside it (`FULL_PAGE` in `AppLayout.tsx`). The layout note is one line of text unless no role creates records in the layout.
- **Common transitions** are common with **every state** or with **chosen states** (all but the target to start with), drawn once from the canvas's *Common* node with their states in the label, and described as *Common: …* in lists and the record's flow. Plain flow helpers moved to `pages/blueprints/flow.ts`, so pages no longer import the React Flow module directly.
- **Layout in use:** the create dialog shows, for each layout, which roles create records in it (their role's layout, `layoutUse.ts`), and the designer says whose new records follow the blueprint, with a warning when no role creates records in its layout.
- **Module builder:** renaming picklist values (*Renamed values*, guessed by position) sends `renameValues`; deleting a layout names the blueprints it deletes.
- **Tests:** `phase21.test.tsx` (the canvas is mocked: React Flow needs a layout engine). 150 tests across 22 files.

## Phase 20: UI/UX improvements (in progress, started 2026-12-19)

One page at a time from the Figma designs. First, Settings (UX-21 to UX-23).

- **Settings page:** one shadowed card per group (*People and access*, *Customization*, *Integrations*, *Organization*) listing links to its pages, instead of one card per page. A page's description shows on hover or focus. Four cards per row from 1200 px, then two, and one on phones.
- **Settings side navigation** (`SettingsNav.tsx`) on `/settings` and every page under it, in place of the CRM's: all pages by group, *Back to CRM*, and a search that also finds the features inside pages (`features` in `sections.tsx`) and opens them directly. On phones the Settings page has the search above its cards.
- **Functions** have their own page under *Settings → Integrations* (`/settings/functions`, `FunctionsPage`), beside the tab in Automation. Function pages moved to `/settings/functions/:id`; the old addresses redirect (`RedirectTo` now fills in `:params`).
- **Tests:** `phase20.test.tsx`. The suite's time limit per test is 15 s, since long form tests slow down as the suite grows. 136 tests across 21 files.

## Phase 15: Python SDK (2026-12-18)

The web side of SDK-9 for the Python SDK (`../rifcrm-sdk/python`).

- **Quick start** on each API app's page: a *Python SDK* choice beside curl and Node.js, with the app's client ID and the API's address filled in: client credentials for server apps, and the sign-in flow with PKCE (no secret for browser / mobile apps) when the app has redirect URIs. The note under it now says PHP and Java are coming.
- **API reference:** Python is marked available in the *Client SDKs* table, and the example switches between Node.js and Python.
- **Node.js quick start** installs `rifcrm-sdk-0.1.1.tgz`, the Node.js SDK's new version.
- **Tests:** `phase15.test.tsx`; `phase18.test.tsx` now mocks the workflow that opens after *Create workflow*, which removes an unhandled error from the run. 127 tests across 20 files.

## Phase 19: More ways to run functions (2026-12-17)

The web side of FN-12 to FN-15 (RifCRM v3, `../docs/spec-v3.md`).

- **Triggers tab** on the function page (`FunctionTriggers.tsx`): the schedule (every 15 or 30 minutes, hourly, daily or weekly, at a time, in a time zone that starts as the Admin's), with the next run; the record button (label, roles that see it, confirmation, a form of up to 10 inputs); and the API endpoint with a curl example and the scope it needs.
- **Record pages:** function buttons (`crm/FunctionButtons.tsx`) next to *Edit*, for the people whose role the button allows. A button with a confirmation or a form opens a dialog; the function's `message` (or the fields it updated) shows as a notification, its error in the dialog.
- **Categories (FN-15):** *New function* asks first what runs it (*Automation*, *Scheduled* or *API (FaaS)*, fixed afterwards); the module is only asked for automation functions. The functions list shows each category; the function page names its trigger tab after it (*Workflows & button*, *Schedule*, *Endpoint*) and shows only that; tests ask for a record, nothing, or a request body; the workflow action lists automation functions only.
- **Runs** say what started them (schedule, button, API endpoint); the functions list shows each function's triggers.
- **Roles and API apps:** the `invoke` action (*Functions: let API apps call function endpoints*) in the role editor, and *Function endpoints: Call* among app scopes.
- **Tests:** `phase19.test.tsx`. 124 tests across 19 files.

## Phase 18: Functions (2026-12-16)

The web side of FN-1 to FN-11 (RifCRM v3, `../docs/spec-v3.md`).

- **Functions tab** under *Settings → Automation* (`functions:read`): each function's module, version (and whether the draft changed), last run, failures in 24 hours and status; *New function* (Admins) with label, name, module and description.
- **Function page** (`/settings/automation/functions/:id`, `FunctionPage`): *Code* (the Monaco editor with autocomplete from `GET /functions/types`, *Save draft*, and a test panel: a record of the module or JSON input, a one-time warning when the function may make outside requests, and the run's result, log and calls, simulated writes marked); *Settings* (label, description, module, allowed domains, secrets, the workflows using it, delete); *Versions* (code, note, *Restore as draft*); *Runs* (filters, pagination and the open run in the address). The header has the *On* switch and *Publish* (with a note). Read-only without the Admin role.
- **Workflows:** a *Run a function* action (published functions of the module, *Apply the updates it returns*); the run history links to the function's run; the workflow test explains that functions aren't run.
- **Organization page:** a *Functions* switch. **Notifications:** the `function.disabled` type.
- **Code editor** (`components/CodeEditor.tsx`): Monaco 0.58 with local workers (`monaco-editor`, `@monaco-editor/react`), lazy-loaded; `dompurify` pinned to 3.5.1 through `overrides` for a clean audit. Checked under the production CSP.
- **Tests:** `phase18.test.tsx`. 118 tests across 18 files.

## Phase 14: Client SDKs in the web app (2026-12-16)

The web side of SDK-9 (RifCRM v2, `../docs/spec-v2.md` §14).

- **Quick start** on each API app's page: a *curl* / *Node.js SDK* switch and a *Copy* button. The Node.js code has the app's client ID and the API's address filled in: client credentials for server apps, and the sign-in flow with PKCE when the app has redirect URIs (without a secret for browser / mobile apps).
- **API reference:** a *Client SDKs* section with the languages, packages and status (Node.js available; Python, PHP and Java coming), how to install, and a Node.js example.
- **The API's address** in the quick start and the *Token endpoint* field now comes from the OpenAPI document, as on the reference page, instead of the web app's address.
- `pages/admin/apiApps/sdks.tsx`: the SDK list (`SDKS`, kept in step with the developer guide), the Node.js snippets, `CodeSnippet` and `SdkSection`.
- **Tests:** `phase14.test.tsx`. 108 tests across 17 files.

## Fix: workflows and deleted fields (2026-12-14)

The web side of the API fix for workflows that used a deleted field.

- **Module builder:** the delete-field confirmation says what else is cleaned up and that workflows using the field are switched off. Afterwards, a warning names the workflows switched off (`FieldDeleteResult` in `api/types.ts`), and the automation pages are refreshed.
- **Tests:** `ModuleBuilder.test.tsx`. 105 tests across 16 files.

## Phase 13: Webhooks (2026-12-14)

Delivers the web side of API-20 and API-21 (RifCRM v2, `../docs/spec-v2.md`). After the first review, webhooks became a standalone feature with general webhooks, criteria, custom parameters and custom headers.

- **Webhooks page** (`/settings/webhooks`, `pages/admin/webhooks/WebhooksPage`), a new card under *Settings → Integrations* (`webhooks:read`): every webhook with its URL, what it sends, whether it is general or an app's, Active, the last delivery (including *failed, retrying*) and failures in the last 24 hours.
- **Webhook editor** (`/settings/webhooks/new` and `/:id/edit`, `WebhookEditorPage`): name, URL (checked as the API does), description, Active; kind (general, or an API app, fixed once created; `?appId=` preselects the app); events and modules; criteria with the filter editor when one module is chosen; the payload, standard event or custom parameters (key, then a field of the module or a system value, or text with `{{merge}}` fields inserted from a menu) with a body preview; custom headers, whose stored values are never shown (left empty, they keep their value). The signing secret is shown once in `SecretDialog`, which now takes other labels.
- **Webhook page** (`/settings/webhooks/:id`, `WebhookPage`): the settings in words (criteria through `describeFilter`), *Edit*, and a menu with *Send test event*, *Replace signing secret* and *Delete*; the delivery log with time, event, status, result and attempts, a status filter and pagination in the address, *View* for the body sent and the error, and *Resend* for failed or skipped ones. Refreshes every 10 seconds.
- **App page:** the *Webhooks* card lists the app's webhooks with links, and *New webhook* opens the editor for the app.
- **Audit log:** a *Webhooks* category.
- **Types and hooks:** `Webhook` (with `name`, `app`, `criteria`, `payload`, `params`, `headerNames`), `WebhookParam`, `WebhookWithSecret`, `WebhookDelivery`; hooks in `api/webhooks.ts` under `['webhooks', …]`. Deleting an app refreshes the webhook lists.
- **Tests:** `phase13.test.tsx`. 104 tests across 16 files.

## Phase 12: Developer experience (2026-12-13)

Delivers the web side of API-15 and API-17 (RifCRM v2, `../docs/spec-v2.md`).

- **Usage** card on the app page (`UsageCard`): requests, errors, error rate and last use over 30 days; requests per UTC day as stacked bars (successful and errors) with a tooltip per day, a legend and a *Table* view; the last 50 calls with status, time and acting user. Fits phones (date and time, method and path on two lines).
- **API reference** (`/settings/api-apps/reference`, `ApiReferencePage`): drawn from `/api/v1/openapi.json` fetched with the person's session, so it shows the organization's modules and fields. Base URL, token endpoint and authorization page from the document; search and section filter kept in the address (`?q=`, `?tag=`); each operation opens to show what it needs, its parameters, request body fields (required marked), responses and a JSON example of the request and response with *Copy as curl*. Record endpoints appear once, as `/{module}/…`, in a *Records* section whose module picker (kept as `?module=`) sets the fields and examples. `code` spans in descriptions render as code. Linked from the API apps page and each app's quick start.
- **Types and hooks:** `ApiUsage`; `useAppUsage` (`['api-apps', 'usage', id]`), `useOpenApi` (`['openapi']`) and the `OpenApiDocument` types it reads.
- **Tests:** `phase12.test.tsx`. 92 tests across 15 files.

## Phase 11: Access on behalf of users (2026-12-13)

Delivers the web side of API-7 and API-9, and completes API-1 and API-8 (RifCRM v2, `../docs/spec-v2.md`).

- **Consent page** (`/oauth/authorize`, `pages/oauth/AuthorizePage.tsx`): stands alone like the sign-in pages, behind sign-in. Shows the app, the organization and the signed-in person (*Not you?* signs out), the requested access in plain words with what the person can't do themselves, and *Allow* / *Deny*. Access approved before returns to the app at once. A bad client or redirect URI shows an error on the page; other errors offer *Back to \<app\>*. Leaving the page goes through `pages/oauth/leave.ts`, so tests can mock it.
- **Profile → Connected apps** (`ConnectedAppsCard`): the apps the person approved, their access and last use, with *Remove*.
- **App types:** the *New app* dialog asks for *Server* or *Browser / mobile*. Browser / mobile apps have no role and no secret (no secret dialog: the app page opens directly) and need a redirect URI; they can list allowed origins. Redirect URIs and origins are checked as the API does (`addressProblem` in `apiApps/helpers.ts`).
- **App page:** the type, the authorization page address, a *Sign-in* card (redirect URIs, allowed origins), *People who approved it* with *Revoke*, and quick-start requests for the flows the app uses. Browser / mobile apps show no secrets section.
- **List:** *Type* and *Acts as* columns (itself with its role, and/or the people who approve it, with their number).
- **Fixes:** signing in now returns to the page that asked for it, such as the consent page (`GuestOnly` redirected to `/` first); page header buttons no longer wrap next to a long subtitle.
- **Types and hooks:** `ApiApp.allowedOrigins` and `grantCount`, `AccessLine`, `AppGrant`, `ConnectedApp`, `AuthorizeRequest`; hooks for grants, connected apps and the consent request (keys `['api-apps', 'grants', id]`, `['connected-apps']`, `['oauth', 'authorize', search]`).
- **Tests:** `phase11.test.tsx`. 86 tests across 14 files.

## Phase 10: API apps (2026-12-12)

Delivers the web side of API-1 to API-5, API-13 and API-14 (RifCRM v2, `../docs/spec-v2.md`).

- **Settings → Integrations → API apps** (`/settings/api-apps`, `api_apps:read`): the organization's apps with status, role, scopes and last use, and a warning when API access is off.
- **New app / Edit** (`ApiAppDialog`): name, description, role, requests per minute (10 to 1,200) and scopes in a matrix (`ScopePicker`) with *Full access*. Full screen on phones.
- **One-time secret** (`SecretDialog`): after creating an app or a secret, the client ID and secret with copy buttons and a warning that the secret won't be shown again.
- **App page** (`/settings/api-apps/:id`): Active switch, active tokens, client ID, token endpoint, secrets (create up to 2, revoke), access (role, app user, rate limit, scopes), activity (last use, link to the app's audit entries, *Revoke all tokens*), a `curl` quick start and *Delete app*. Read-only without `api_apps:update`.
- **Organization:** an *API access* switch.
- **Users:** app users have an *App* label and a *Manage app* link instead of the actions menu; they are left out of the manager picker.
- **Audit log:** *via \<app\>* next to the actor, an *API app* filter (also from `?appId=`), an *API apps* category, and the empty-value filters now show their label (*All activity*).
- **Types and hooks:** `ApiApp`, `ScopeResource` and friends in `api/types.ts`; `User.isApp`, `Organization.apiEnabled`, `AuditLog.app`; hooks in `api/apiApps.ts` (keys under `['api-apps', …]`).
- **Tests:** `phase10.test.tsx`. 76 tests across 13 files.

## Phase 9: Custom dashboards (2026-12-09)

Delivers the web side of RPT-11 to RPT-14.

- **Dashboard selector** (`DashboardSwitcher`) at the top of the Dashboard page and of every custom dashboard: *Home* (the built-in dashboard, the default) and the custom dashboards the user can open, their own first, each with its sharing or owner; *New dashboard* (name, description, sharing) for `dashboards:create`. There is no separate menu entry: the *Dashboard* item stays highlighted on `/dashboards/:id`, and `/dashboards` redirects to `/`.
- **Dashboard page** (`/dashboards/:id`): widgets in a 6-column grid (a third, half or full; two columns on tablets, one on phones), each loading on its own with a skeleton, an error when it fails (403 for unreadable modules, "needs editing" after a field was deleted) and a *Show as a table* toggle on charts. *Refresh* reloads every widget and updates the *as of* time. *Edit dashboard* (`?edit=1`) adds widgets, moves them earlier or later, changes their width, edits or removes them (each change is saved at once) and opens *Settings*. *Duplicate* and *Delete*.
- **Widget editor** (`WidgetEditorDialog`): title, type, width; data from a report or a module (related modules and criteria with the filter editor); groupings and measures as the type needs (labels per type in `widgetMeta.ts`); options (horizontal, stacked, summary comparison, table rows); a live preview through `POST /dashboards/widgets/preview`.
- **Charts** (`pages/dashboards/charts/`), hand-written SVG: bar (grouped, stacked, horizontal), line, area (stacked), pie, donut (with the total), funnel (ordinal blue), heat map (sequential blue with a scale), bubble (one colour, top five labelled without collisions); pivot table with row and column totals, summary tile with the change against the previous period, and a rows table. Bars ≤ 24px with a 4px rounded end and 2px gaps, 2px lines, 8px markers with a surface ring, hairline grid, whole-number ticks for counts, a hover tooltip on every mark and a legend for two or more series. Categorical colours follow the validated reference order; beyond 8, *Other*. Picklist groups follow option order and periods run oldest first.
- **Drill-down** (`/dashboards/:id/widgets/:widgetId/records?keys=…&label=…`): clicking a mark opens the records behind it.
- **Reports:** *Add to dashboard* on a report (existing or new dashboard, a type; the widget takes the report's grouping and first summary), and the dashboards that use the report.
- **Hooks** in `api/dashboards.ts` (keys under `['dashboards', …]`), types in `api/types.ts`.
- **Tests:** `phase9.test.tsx`. 67 tests across 12 files.

## Phase 8: Custom reports (2026-12-07)

Delivers the web side of RPT-7 to RPT-10.

- **Reports home** (`/reports`): the built-in *Team performance* card and a searchable table of custom reports (modules, owner, sharing, modified), with *New report* for `reports:create`. The team report moved to `/reports/team` with a breadcrumb; old `/reports?range=…` links redirect there.
- **Report builder** (`/reports/new`, `/reports/:id/edit`; `pages/reports/custom/`): name and required description; primary module and related modules (parents through reference fields, one child with *Include … without …*); columns grouped by module with reorder; criteria per module with the filter editor; up to two groupings (date periods) and summaries (sums and averages a child would repeat are disabled); sort; sharing; *Run* previews the result. API validation errors are listed.
- **Report view** (`/reports/:id`): summary table with subtotals and the grand total, the records with links (first column of each module, references), pagination, *Refresh* with the time of the figures, *Edit*, *Export CSV*, *Duplicate*, *Delete*.
- **Relative dates in the filter editor:** date and date-time values offer *A specific date* or a period (today, this week, last month, this quarter, last 30 days…), in every filter: list filters, list views, workflow criteria and reports. Chips read “Close date is this month”.
- **Hooks** in `api/customReports.ts` (keys under `['reports', 'custom', …]`), types in `api/types.ts`.
- **Tests:** `phase8.test.tsx`. 59 tests across 11 files.

## Phase 7: Settings page (2026-12-07)

Delivers UX-20.

- **Gear button** in the top bar, next to the notification bell, opens **Settings** (`/settings`). It shows only if the user can open at least one administration page, and is highlighted while in Settings.
- **Settings page:** cards for each administration page, grouped as *People and access* (Users, Roles & Permissions, Reporting Hierarchy), *Customization* (Modules & Fields, Automation) and *Organization* (Organization, Audit Log). Each card shows only with its permission. The list lives in `pages/settings/sections.tsx`.
- **Side navigation** keeps the dashboard, reports and modules; the *Administration* section is gone.
- **Routes:** every administration page is under `/settings/…` (`users`, `roles`, `hierarchy`, `organization`, `audit-log`, plus the existing `modules` and `automation`) inside `SettingsSectionLayout`, which adds a *Settings › Section* breadcrumb. It replaces the back links of the module builder and workflow editor. The old addresses redirect, keeping the query string (`components/RedirectTo.tsx`). Dashboard shortcuts and the *Roles & Permissions* link on the modules page use the new addresses.
- **Tests:** `phase7.test.tsx` (gear, sections by permission, redirects, breadcrumbs). 52 tests across 10 files.

## Phase 6: Automation (2026-12-06)

- **Automation page** (`/settings/automation`, needs `automation:read`):
  - a *Workflows* tab listing each workflow's trigger and actions in words, its last run and an *Active* switch;
  - *Field updates* and *Email notifications* tabs listing the saved actions (AUT-10): what each does, the workflows that use it (as links), and delete (disabled while in use);
  - an *Email templates* tab showing which email notifications use each template (templates in use can't be deleted).
- **Workflow editor** (`/settings/automation/workflows/:id`, `new` to create):
  - **When:** a record is created, updated (optionally only when chosen fields change) or deleted, or a date is reached (amount, unit, before or after, date field, time of day for date fields). A sentence summarizes the trigger.
  - **Only if:** criteria with the list filter editor, without the *Me* option.
  - **Then:** up to 10 ordered actions. *Update fields* and *Send an email* pick one of the module's saved field updates or email notifications, with a one-line summary, *New …* in the list to create one in a dialog (it is then selected), and a pencil to edit the chosen one. *Create a record* picks the module, a link back, the owner, and field mappings prefilled with the required fields.
  - API validation errors are listed per action.
  - Saved workflows also get **Run history** (expandable per-action outcomes, status filter, links to created records) and **Test** (a dry run on a chosen record: criteria match, field changes, the rendered email in a sandboxed frame, the record that would be created, with users and linked records by name).
- **Saved action dialog** (`SavedActions.tsx`): name, module (fixed when opened from a workflow), description, and the field update or email settings. A field update sets a value, copies a compatible field, clears it, or sets days from today or a date; an email notification picks a template and recipients. When editing, it lists the workflows the change will affect.
- **Run history and Test** show each saved action's name.
- **Template editor:**
  - name, module, subject and body with formatting hints, and *Insert merge field* at the cursor in the subject or body;
  - a live preview rendered by the API with a real record, shown in a sandboxed iframe.
- **Shared pieces:** `api/automation.ts`, `pages/automation/` (`helpers.ts`, `ValueInput`, `ActionEditors`, `SavedActions`), and `FilterFields` gained `allowMe`.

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
