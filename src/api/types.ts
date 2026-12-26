export type UserStatus = 'INVITED' | 'ACTIVE' | 'DISABLED';

export interface RoleRef {
  id: string;
  name: string;
  displayName: string;
}

export interface UserRef {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface User extends UserRef {
  orgId: string;
  phone: string | null;
  department: string | null;
  jobTitle: string | null;
  avatarUrl: string | null;
  timezone: string;
  language: string;
  status: UserStatus;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  managerId: string | null;
  manager: UserRef | null;
  roles: RoleRef[];
  emailNotifications: boolean;
  /** App users act for a server API app (Phase 10). They cannot sign in. */
  isApp: boolean;
  apiApp: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionUser extends User {
  permissions: string[];
}

export interface Role extends RoleRef {
  orgId: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
  parentId: string | null;
  parent: RoleRef | null;
  userCount: number;
  effectivePermissions?: string[];
}

export interface PermissionResource {
  resource: string;
  label: string;
  group: 'system' | 'crm' | 'custom';
  actions: string[];
}

export interface HierarchyNode {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  jobTitle: string | null;
  avatarUrl: string | null;
  status: UserStatus;
  managerId: string | null;
  reports: HierarchyNode[];
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  userCount: number;
  /** API apps can call the API (Phase 10). */
  apiEnabled: boolean;
  /** Off stops every function of the organization (FN-11). */
  functionsEnabled: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  changes: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
  actor: UserRef | null;
  /** The API app the action was made with (Phase 10). */
  app: { id: string; name: string } | null;
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: { path: string; message: string }[] };
}

// ---------------------------------------------------------------- CRM modules (Phase 2)
export type FieldType =
  | 'text' | 'textarea' | 'integer' | 'decimal' | 'currency' | 'date' | 'time' | 'datetime'
  | 'picklist' | 'multipicklist' | 'boolean' | 'reference' | 'user' | 'email' | 'phone' | 'url';

export interface FieldOptions {
  values?: string[];
  targetModules?: string[];
  onDelete?: 'set_null' | 'cascade' | 'restrict';
  precision?: number;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  minDate?: string;
  maxDate?: string;
  pattern?: string;
  patternMessage?: string;
}

export interface FieldDef {
  id: string;
  name: string;
  label: string;
  type: FieldType;
  isSystem: boolean;
  required: boolean;
  isUnique: boolean;
  readOnly: boolean;
  showInList: boolean;
  section: string;
  position: number;
  helpText: string | null;
  defaultValue: unknown;
  options: FieldOptions;
}

/** The answer to deleting a field. */
export interface FieldDeleteResult {
  deleted: boolean;
  valuesCleared: number;
  /** Workflows whose criteria or trigger used the field, switched off for review. */
  workflowsSwitchedOff: { id: string; name: string }[];
  /** Layout and validation rules deleted because they were about the field (AUT-18). */
  rulesDeleted?: string[];
  /** Rules that lost a condition, check or action on it, switched off for review. */
  rulesSwitchedOff?: string[];
}

export interface ModuleDef {
  id: string;
  name: string;
  displayName: string;
  singularName: string;
  description: string | null;
  icon: string;
  isSystem: boolean;
  isEnabled: boolean;
  titleFields: string[];
  position: number;
  version: number;
  createdAt: string;
  updatedAt: string;
  fields: FieldDef[];
  /** Sections of the layout this user gets (the standard layout in the module builder). */
  sections: LayoutSectionDef[];
  /** The layout `sections` come from (GET /modules only). */
  layout?: { id: string; name: string };
  /** Active layout rules of the user's layout (AUT-13), GET /modules and /modules/{name} only. */
  layoutRules?: LayoutRuleDef[];
  /** Active validation rules of the module (AUT-17). */
  validationRules?: ValidationRuleDef[];
  /** The module's active assignment rule (AUT-25), GET /modules and /modules/{name} only. */
  assignmentRule?: { name: string } | null;
}

export interface LayoutSectionDef {
  name: string;
  fields: string[];
}

/** A module layout in the builder. The standard layout has id "standard" and holds every field. */
export interface LayoutDef {
  id: string;
  name: string;
  description: string | null;
  sections: LayoutSectionDef[];
  roleIds: string[];
  isStandard: boolean;
  createdAt: string;
  updatedAt: string;
}

export const FILTER_OPS = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'contains', 'empty'] as const;
export type FilterOp = (typeof FILTER_OPS)[number];

/** One list filter: the API's `field[op]=value` query syntax as an object. */
export interface ViewFilter {
  field: string;
  op: FilterOp;
  value: string;
}

export type ViewVisibility = 'private' | 'org' | 'roles';

/** A saved list view (columns, criteria, sort and who can use it). */
export interface ListView {
  id: string;
  module: string;
  name: string;
  description: string | null;
  /** Field names plus "owner", "createdAt", "updatedAt". Empty = the module's default columns. */
  columns: string[];
  filters: ViewFilter[];
  sort: string | null;
  visibility: ViewVisibility;
  roleIds: string[];
  owner: { id: string; firstName: string; lastName: string };
  isOwner: boolean;
  canEdit: boolean;
  canDelete: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A module as listed in the module builder (includes disabled modules). */
export interface BuilderModule extends ModuleDef {
  recordCount: number;
}

export interface RecordRef {
  id: string;
  module: string;
  title: string | null; // null = no permission to read the target module
  email?: string;
}

export interface RecordUser extends UserRef {
  avatarUrl: string | null;
}

export type RecordData = Record<string, unknown>;

export interface CrmRecord {
  id: string;
  module: string;
  title: string;
  data: RecordData;
  refs: Record<string, RecordRef | null>;
  owner: RecordUser | null;
  /** The layout whose blueprints the record follows (UX-24); `standard` for the standard layout. */
  layout?: { id: string; name: string };
  createdBy: RecordUser | null;
  updatedBy: RecordUser | null;
  createdAt: string;
  updatedAt: string;
  /** On create: the assignment rule and entry that chose the owner (AUT-25). */
  assignedBy?: { rule: string; entry: string };
  /** On create: false when the rules gave the record to someone whose records the creator can't see; only id, module and owner come back. */
  visible?: false;
}

export interface RelatedGroup {
  module: { name: string; displayName: string; singularName: string; icon: string };
  field: { name: string; label: string };
  total: number;
  records: CrmRecord[];
}

export interface BulkResult {
  succeeded: string[];
  failed: { id: string; code: string; message: string }[];
}

export interface ImportResult {
  dryRun: boolean;
  total: number;
  created: number;
  failed: number;
  errors: { row: number; errors: { path: string; message: string }[] }[];
  columns: { mapped: { column: string; field: string }[]; ignored: string[] };
}

export interface ConvertLeadResult {
  leadId: string;
  accountId: string;
  contactId: string;
  opportunityId: string | null;
  movedRecords: number;
}

// --- Phase 4: notifications and reports -------------------------------------

export interface AppNotification {
  id: string;
  type: 'record.assigned' | 'record.reminder' | 'function.disabled' | 'wizard.draft_expiring' | 'assignment.unavailable';
  title: string;
  body: string | null;
  link: string | null;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
  actor: { id: string; firstName: string; lastName: string; avatarUrl: string | null } | null;
}

export interface NotificationPage extends Paginated<AppNotification> {
  unreadCount: number;
}

export type ReportScope = 'team' | 'org';

/** Money per currency code. */
export type Money = Record<string, number>;

export interface ReportFigures {
  leads: { created: number; converted: number; open: number } | null;
  opportunities: { open: number; openAmount: Money; won: number; wonAmount: Money; lost: number; winRate: number | null } | null;
  tasks: { completed: number; open: number; overdue: number } | null;
  activities: { total: number; completed: number; byType: Record<string, number> } | null;
}

export interface ReportMember extends ReportFigures {
  user: { id: string; firstName: string; lastName: string; jobTitle: string | null; avatarUrl: string | null; managerId: string | null };
  depth: number;
}

export interface TeamReport {
  range: { from: string; to: string };
  scope: ReportScope;
  members: ReportMember[];
  totals: ReportFigures;
}

export type TrendInterval = 'day' | 'week' | 'month';

export interface TrendPoint {
  period: string;
  leadsCreated: number | null;
  opportunitiesWon: number | null;
  tasksCompleted: number | null;
  activities: number | null;
}

export interface TrendReport {
  range: { from: string; to: string };
  scope: ReportScope;
  interval: TrendInterval;
  points: TrendPoint[];
}

export interface FeedItem {
  id: string;
  action: 'record.created' | 'record.updated' | 'record.deleted' | 'lead.converted';
  module: { name: string; singularName: string; icon: string };
  /** `title` is null once the record has been deleted. */
  record: { id: string; title: string | null; exists: boolean };
  changedFields: string[];
  actor: { id: string; firstName: string; lastName: string; avatarUrl: string | null } | null;
  createdAt: string;
}


// ---------------------------------------------------------------------------
// Automation (Phase 6)
// ---------------------------------------------------------------------------

export type RecordEvent = 'create' | 'update' | 'delete';

export type WorkflowTrigger =
  | { type: 'record'; events: RecordEvent[]; fields?: string[] }
  | { type: 'date'; field: string; amount: number; unit: 'minutes' | 'hours' | 'days'; direction: 'before' | 'after'; time?: string };

export interface FieldUpdateDef {
  field: string;
  mode: 'value' | 'field' | 'clear' | 'relative';
  value?: unknown;
  sourceField?: string;
  base?: string;
  days?: number;
}

export interface MappingDef {
  field: string;
  mode: 'value' | 'field';
  value?: unknown;
  sourceField?: string;
}

/** Settings of a saved field update. */
export interface FieldUpdateConfig {
  updates: FieldUpdateDef[];
}
/** Settings of a saved email notification. */
export interface EmailConfig {
  templateId: string;
  recipientFields: string[];
  toOwner: boolean;
}
export type SavedActionType = 'field_update' | 'email';

export type CreateRecordAction = { type: 'create_record'; module: string; mappings: MappingDef[]; owner: { mode: 'record_owner' | 'user' | 'rules'; userId?: string }; linkField?: string | null };

/** Runs a function (FN-9); `applyUpdates` sets the fields it returns in `updates` on the record. */
export type FunctionAction = { type: 'function'; functionId: string; applyUpdates: boolean };

/** A workflow step: a saved field update or email notification (by id), a record to create, or a function to run. */
/** Gives the record an owner with the module's active assignment rule (AUT-26). */
export type AssignAction = { type: 'assign' };

export type WorkflowAction = { type: SavedActionType; actionId: string } | CreateRecordAction | FunctionAction | AssignAction;

/** A reusable field update or email notification, shared by the module's workflows. */
export type SavedAction = {
  id: string;
  module: string;
  moduleName: string;
  name: string;
  description: string | null;
  usedBy: { id: string; name: string }[];
  createdAt: string;
  updatedAt: string;
} & ({ type: 'field_update'; config: FieldUpdateConfig } | { type: 'email'; config: EmailConfig });

export type RunStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped';

export interface Workflow {
  id: string;
  module: string;
  moduleName: string;
  name: string;
  description: string | null;
  isActive: boolean;
  activatedAt: string | null;
  trigger: WorkflowTrigger;
  criteria: ViewFilter[];
  actions: WorkflowAction[];
  lastRun: { status: RunStatus; createdAt: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActionResult {
  index: number;
  /** `webhook` only in blueprint runs. */
  type: WorkflowAction['type'] | 'webhook';
  /** Saved actions: their name when the run happened. */
  name?: string;
  status: 'done' | 'skipped' | 'failed';
  message: string;
  recordId?: string;
  module?: string;
  /** function: its run, in the function's run history. */
  functionRunId?: string;
}

export interface WorkflowRun {
  id: string;
  workflowId: string;
  recordId: string;
  recordTitle: string;
  event: RecordEvent | 'date';
  status: RunStatus;
  message: string | null;
  results: ActionResult[];
  dueAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

export interface WorkflowTestResult {
  record: { id: string; title: string };
  matches: boolean;
  actions: {
    index: number;
    type: WorkflowAction['type'];
    name?: string;
    error?: string;
    changes?: { field: string; label: string; from: unknown; to: unknown }[];
    email?: { to: string[]; skipped: number; subject: string; text: string; html: string };
    module?: string;
    moduleName?: string;
    values?: { field: string; label: string; value: unknown }[];
    /** function: what would happen (functions are not run by a workflow test). */
    message?: string;
  }[];
}

export interface EmailTemplate {
  id: string;
  module: string;
  moduleName: string;
  name: string;
  subject: string;
  body: string;
  usedBy: { id: string; name: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface TemplatePreview {
  record: { id: string; title: string } | null;
  subject: string;
  text: string;
  html: string;
}

// ---------------------------------------------------------------------------
// Custom reports (Phase 8)
// ---------------------------------------------------------------------------

/** "p" is the primary module; "r1".."r3" the related modules. */
export type ReportSource = 'p' | 'r1' | 'r2' | 'r3';
export type RelationKey = Exclude<ReportSource, 'p'>;
export type ReportInterval = 'day' | 'week' | 'month' | 'quarter' | 'year';
export type SummaryFn = 'sum' | 'avg' | 'min' | 'max';

export interface ReportRelation {
  key: RelationKey;
  /** parent: a reference field of the primary module points to it; child: its reference field points to the primary module. */
  kind: 'parent' | 'child';
  module: string;
  field: string;
  /** Child only: keep primary records that have no child. */
  includeEmpty?: boolean;
}

export interface ReportColumnRef {
  source: ReportSource;
  /** A field name, or "owner" / "createdAt" / "updatedAt". */
  field: string;
}

export interface ReportDefinition {
  module: string;
  relations: ReportRelation[];
  columns: ReportColumnRef[];
  /** Criteria in list filter syntax ("ownerId" for the owner). */
  filters: (ReportColumnRef & ViewFilter)[];
  groupBy: (ReportColumnRef & { interval?: ReportInterval })[];
  summaries: (ReportColumnRef & { fn: SummaryFn })[];
  sort: (ReportColumnRef & { desc?: boolean })[];
  showDetails: boolean;
}

export interface CustomReport {
  id: string;
  name: string;
  description: string;
  module: string;
  modules: string[];
  grouped: boolean;
  visibility: ViewVisibility;
  roleIds: string[];
  owner: { id: string; firstName: string; lastName: string };
  isOwner: boolean;
  canEdit: boolean;
  canDelete: boolean;
  createdAt: string;
  updatedAt: string;
  definition?: ReportDefinition;
  /** GET only: dashboards with a widget built from this report. */
  usedBy?: { id: string; name: string }[];
  usedByOthers?: number;
}

export interface ReportRefValue { id: string; module: string; title: string | null }
export type ReportCell = string | number | boolean | string[] | ReportRefValue | null;

export interface ReportResultColumn {
  key: string;
  source: ReportSource;
  field: string;
  label: string;
  type: FieldType | 'user' | 'datetime';
  module: string;
  options?: string[];
}

export interface ReportGroup {
  /** 1 = first grouping only (a subtotal when there are two), 2 = both. 0 = grand total. */
  level: number;
  keys: ReportCell[];
  count: number;
  primaryCount?: number;
  /** By "<source>.<field>:<fn>". */
  values: Record<string, number | null>;
}

export interface ReportDimension { key: string; label: string; type: string; interval: ReportInterval | null; options?: string[] }

export interface ReportResult {
  report?: CustomReport;
  columns: ReportResultColumn[];
  groupBy: ReportDimension[];
  summaries: { key: string; label: string; fn: SummaryFn }[];
  child: { key: RelationKey; label: string; primaryLabel: string } | null;
  rows: { ids: Partial<Record<ReportSource, string>>; cells: Record<string, ReportCell> }[];
  groups: ReportGroup[];
  totals: ReportGroup;
  truncated: boolean;
  meta: Paginated<unknown>['meta'];
  generatedAt: string;
}

// ---------------------------------------------------------------------------
// Custom dashboards (Phase 9)
// ---------------------------------------------------------------------------

export const WIDGET_TYPES = ['bar', 'line', 'area', 'pie', 'donut', 'funnel', 'heatmap', 'bubble', 'pivot', 'summary', 'table'] as const;
export type WidgetType = (typeof WIDGET_TYPES)[number];
export type WidgetWidth = 'third' | 'half' | 'full';
export type ComparePeriod = 'week' | 'month' | 'quarter' | 'year';
export type WidgetMeasure = { fn: 'count' } | (ReportColumnRef & { fn: SummaryFn });

export interface Widget {
  id: string;
  title: string;
  type: WidgetType;
  width: WidgetWidth;
  /** Reads a saved report's modules and criteria… */
  reportId?: string;
  /** …or its own. */
  query?: Pick<ReportDefinition, 'module' | 'relations' | 'filters'>;
  dimensions: (ReportColumnRef & { interval?: ReportInterval })[];
  measures: WidgetMeasure[];
  options: { stacked?: boolean; horizontal?: boolean; compare?: ReportColumnRef & { period: ComparePeriod }; limit?: number };
}

export interface Dashboard {
  id: string;
  name: string;
  description: string | null;
  widgetCount: number;
  visibility: ViewVisibility;
  roleIds: string[];
  owner: { id: string; firstName: string; lastName: string };
  isOwner: boolean;
  canEdit: boolean;
  canDelete: boolean;
  createdAt: string;
  updatedAt: string;
  widgets?: Widget[];
}

export interface WidgetData {
  type: WidgetType;
  reportId: string | null;
  reportName: string | null;
  generatedAt: string;
  dimensions?: ReportDimension[];
  measures?: { key: string; label: string; fn: SummaryFn | 'count' }[];
  groups?: ReportGroup[];
  totals?: ReportGroup;
  truncated?: boolean;
  comparison?: { period: ComparePeriod; current: number | null; previous: number | null; change: number | null };
  /** Table widgets. */
  columns?: ReportResultColumn[];
  rows?: ReportResult['rows'];
  total?: number;
}

export interface WidgetRecords extends ReportResult {
  dashboard: { id: string; name: string };
  widget: { id: string; title: string };
}

// ---------------------------------------------------------------- API apps (Phase 10)
export interface ApiAppSecret {
  id: string;
  /** Last 4 characters of the secret. */
  hint: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface ApiApp {
  id: string;
  orgId: string;
  name: string;
  description: string | null;
  type: 'server' | 'public';
  clientId: string;
  active: boolean;
  scopes: string[];
  /** Where people are sent back after approving the app (authorization code flow). */
  redirectUris: string[];
  /** Browser / mobile apps: origins that may call the API with the app's tokens. */
  allowedOrigins: string[];
  rateLimit: number;
  /** Server apps only; browser / mobile apps act only for the people who approve them. */
  appUserId: string | null;
  createdById: string | null;
  createdBy: UserRef | null;
  appUser: { id: string; firstName: string; lastName: string; status: UserStatus } | null;
  role: RoleRef | null;
  secrets: ApiAppSecret[];
  activeTokens: number;
  /** People who approved the app. */
  grantCount: number;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Returned once, when an app or a secret is created. Browser / mobile apps have no secret. */
export interface ApiAppWithSecret extends ApiApp {
  secret?: string;
}

export interface NewSecret extends ApiAppSecret {
  secret: string;
}

export interface ScopeResource {
  resource: string;
  label: string;
  group: 'system' | 'crm' | 'custom';
  actions: string[];
}

/** One line of access in plain words, e.g. { label: 'Leads', detail: 'view and edit' }. */
export interface AccessLine {
  label: string;
  detail: string;
  /** Actions the person doesn't have themselves, so the app won't get them either. */
  missing: string[];
}

/** A person's approval of an API app, as admins see it. */
export interface AppGrant {
  id: string;
  user: { id: string; firstName: string; lastName: string; email: string; status: UserStatus };
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
}

/** Profile → Connected apps. */
export interface ConnectedApp {
  id: string;
  app: { id: string; name: string; description: string | null; type: 'server' | 'public' };
  scopes: string[];
  access: AccessLine[];
  createdAt: string;
  lastUsedAt: string | null;
}

/** GET /oauth/authorize: what the consent page shows. */
export type AuthorizeRequest =
  | {
      status: 'consent';
      app: { name: string; description: string | null; type: 'server' | 'public' };
      organization: { name: string };
      scopes: string[];
      access: AccessLine[];
      alreadyApproved: boolean;
    }
  | { status: 'error'; app: { name: string }; error: string; description: string; redirectTo: string };

/** GET /api-apps/:id/usage (API-15). Days are UTC days, oldest first. */
export interface ApiUsage {
  days: { date: string; requests: number; errors: number }[];
  total: number;
  errors: number;
  errorRate: number | null;
  lastUsedAt: string | null;
  recent: {
    id: string;
    method: string;
    path: string;
    status: number;
    durationMs: number;
    createdAt: string;
    user: { id: string; firstName: string; lastName: string } | null;
  }[];
}

/** One value of a custom payload (API-21): a field sent as stored, or text with {{merge}} fields. */
export interface WebhookParam {
  key: string;
  kind: 'field' | 'text';
  value: string;
}

/** A general webhook (appId null) or a webhook of a server app (API-20, API-21). The secret is only in create and rotate responses. */
export interface Webhook {
  id: string;
  name: string;
  appId: string | null;
  app: { id: string; name: string; active: boolean } | null;
  url: string;
  description: string | null;
  active: boolean;
  events: ('created' | 'updated' | 'deleted')[];
  /** Module names, or ['*'] for all modules. */
  modules: string[];
  criteria: ViewFilter[];
  payload: 'event' | 'custom';
  params: WebhookParam[];
  /** Names of the custom headers; their values are never returned. */
  headerNames: string[];
  secretHint: string;
  createdAt: string;
  updatedAt: string;
  lastDelivery?: { status: WebhookDeliveryStatus; responseStatus: number | null; error: string | null; lastAttemptAt: string | null } | null;
  failedLast24h?: number;
}
export interface WebhookWithSecret extends Webhook {
  secret: string;
}
export type WebhookDeliveryStatus = 'pending' | 'sending' | 'delivered' | 'failed' | 'skipped';
export interface WebhookDelivery {
  id: string;
  eventId: string;
  eventType: string;
  module: string | null;
  recordId: string | null;
  /** The JSON sent (null until built, and for skipped deliveries). */
  body: string | null;
  status: WebhookDeliveryStatus;
  attempts: number;
  nextAttemptAt: string | null;
  lastAttemptAt: string | null;
  responseStatus: number | null;
  error: string | null;
  durationMs: number | null;
  deliveredAt: string | null;
  createdAt: string;
}

// ── Functions (v3, Phase 18) ──────────────────────────────────────────────

export type FunctionRunStatus = 'running' | 'done' | 'failed' | 'timed_out' | 'limited' | 'skipped';

/** A function (FN-1): JavaScript run in a sandbox with the Admin role. */
export interface CrmFunction {
  id: string;
  name: string;
  label: string;
  description: string | null;
  module: string | null;
  moduleLabel: string | null;
  active: boolean;
  publishedVersion: number | null;
  publishedAt: string | null;
  /** The draft differs from the published version (or nothing is published yet). */
  hasDraftChanges: boolean;
  userId: string | null;
  consecutiveFailures: number;
  /** FN-15: what starts it; fixed at creation. */
  category: FunctionCategory;
  /** FN-12: when it runs on its own (scheduled functions). */
  schedule: FunctionSchedule | null;
  scheduleText: string | null;
  nextRunAt: string | null;
  /** FN-13: the button on its module's records. */
  button: FunctionButtonDef | null;
  createdAt: string;
  updatedAt: string;
  /** List only. */
  lastRun?: { id: string; status: FunctionRunStatus; startedAt: string; error: string | null } | null;
  failedLast24h?: number;
}

export interface CrmFunctionDetail extends CrmFunction {
  draftCode: string;
  draftDomains: string[];
  publishedDomains: string[];
  /** Names only: values are never returned. */
  secrets: { name: string; updatedAt: string }[];
  usedBy: { id: string; name: string; isActive: boolean }[];
}

export interface FunctionVersion {
  version: number;
  code: string;
  domains: string[];
  note: string | null;
  createdAt: string;
  publishedBy: { id: string; firstName: string; lastName: string } | null;
}

/** One CRM or outside call of a run. */
export interface FunctionCall {
  kind: 'crm' | 'http';
  op: string;
  module?: string;
  id?: string;
  /** Test runs: a write that was checked but not saved. */
  simulated?: boolean;
  method?: string;
  host?: string;
  path?: string;
  status?: number;
  error?: string;
  durationMs: number;
}

export interface FunctionRun {
  id: string;
  functionId: string;
  version: number | null;
  trigger: 'workflow' | 'test' | 'schedule' | 'button' | 'endpoint';
  /** Who pressed the button, or the app user that called the endpoint. */
  triggeredById: string | null;
  test: boolean;
  workflowId: string | null;
  workflowRunId: string | null;
  recordId: string | null;
  module: string | null;
  status: FunctionRunStatus;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  crmCalls: number;
  httpCalls: number;
  log: { level: 'info' | 'warn' | 'error'; message: string; at: string }[];
  calls: FunctionCall[];
  input: Record<string, unknown> | null;
  result: unknown;
  error: string | null;
  errorLine: number | null;
}

/** FN-15: automation (workflows and record buttons), scheduled, or api (FaaS endpoint). */
export type FunctionCategory = 'automation' | 'scheduled' | 'api';

export type FunctionSchedule =
  | { every: 'm15' | 'm30' | 'hourly'; timezone: string }
  | { every: 'daily'; time: string; timezone: string }
  | { every: 'weekly'; time: string; days: number[]; timezone: string };

export interface FunctionButtonInput {
  name: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'date' | 'boolean';
  required: boolean;
}

export interface FunctionButtonDef {
  label: string;
  /** Roles that see the button; empty = everyone who can open the record. */
  roleIds: string[];
  confirm: string | null;
  inputs: FunctionButtonInput[];
}

/** A button on a record page, as the signed-in person sees it. */
export interface FunctionButton {
  functionId: string;
  label: string;
  confirm: string | null;
  inputs: FunctionButtonInput[];
}

export interface ButtonPressResult {
  runId: string;
  status: FunctionRunStatus;
  message: string | null;
  error: string | null;
  errorLine: number | null;
  /** Labels of the fields the function changed. */
  updated: string[];
}


// ---------------------------------------------------------------------------
// Notes (MOD-12) and blueprints (Phase 21)
// ---------------------------------------------------------------------------

export interface RecordNote {
  id: string;
  body: string;
  author: { id: string; firstName: string; lastName: string; avatarUrl: string | null } | null;
  /** Set when a blueprint transition added the note: it can't be edited. */
  transition: { blueprintId: string; id: string; label: string } | null;
  canEdit: boolean;
  canDelete: boolean;
  createdAt: string;
  updatedAt: string;
}

export type NoteMode = 'off' | 'optional' | 'required';

export interface BlueprintState {
  value: string;
  start: boolean;
  x: number;
  y: number;
}

/** A blueprint's After action: a workflow action, or sending to a general webhook. */
export type BlueprintAction = Exclude<WorkflowAction, AssignAction> | { type: 'webhook'; webhookId: string };

export interface BlueprintTransition {
  id: string;
  label: string;
  /** States it starts from; null: common with every state. */
  from: string[] | null;
  to: string;
  /** Drawn from the common node: with every state (`from` null) or with the states in `from`. */
  common?: boolean;
  /** #rrggbb; null: the default blue. */
  color?: string | null;
  before: { owner: boolean; userIds: string[]; roleIds: string[]; criteria: ViewFilter[] };
  during: { fields: { field: string; required: boolean }[]; note: NoteMode };
  after: { actions: BlueprintAction[] };
}

export interface BlueprintSummary {
  id: string;
  name: string;
  description: string | null;
  module: { name: string; displayName: string; singularName: string };
  layout: { id: string; name: string };
  field: { name: string; label: string; values: string[] };
  isActive: boolean;
  activatedAt: string | null;
  stateCount: number;
  transitionCount: number;
  recordCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Blueprint extends BlueprintSummary {
  criteria: ViewFilter[];
  states: BlueprintState[];
  transitions: BlueprintTransition[];
  /** Records in each state. */
  counts: Record<string, number>;
}

export interface BlueprintMove {
  id: string;
  kind: 'transition' | 'automation';
  blueprint: { id: string; name: string };
  transition: { id: string; label: string | null } | null;
  from: string | null;
  to: string | null;
  user: { id: string; firstName: string; lastName: string } | null;
  /** The automation that set the field (kind automation). */
  via: string | null;
  changes: Record<string, { from: unknown; to: unknown }>;
  note: { id: string; body: string } | null;
  record: { id: string; title: string };
  status: 'none' | 'pending' | 'running' | 'done' | 'failed' | 'skipped';
  message: string | null;
  results: ActionResult[];
  createdAt: string;
  finishedAt: string | null;
}

/** A transition the user may use now, with what it asks for. */
export interface UsableTransition {
  id: string;
  label: string;
  to: string;
  color?: string | null;
  fields: { field: string; label: string; type: string; required: boolean }[];
  note: NoteMode;
}

/** A blueprint the record is in (GET /{module}/{id}/transitions). */
export interface RecordBlueprint {
  blueprint: { id: string; name: string; field: string; fieldLabel: string };
  state: string;
  flow: { states: BlueprintState[]; transitions: { id: string; label: string; from: string[] | null; to: string; common?: boolean; color?: string | null }[] };
  transitions: UsableTransition[];
}

// ── Wizards (Phase 22, WIZ-1 … WIZ-12) ────────────────────────────────────

export type WizardButtonAction = 'goto' | 'save' | 'save_new' | 'draft' | 'function';

/** A custom button on a wizard screen (WIZ-12). */
export interface WizardButton {
  id: string;
  label: string;
  color: string | null;
  position: 'before' | 'after';
  action: WizardButtonAction;
  screenId: string | null;
  functionId: string | null;
  confirm: string | null;
  /** In the caller's wizard: the function's label. */
  functionLabel?: string | null;
}

export interface WizardScreen {
  id: string;
  name: string;
  description: string | null;
  sections: LayoutSectionDef[];
  labels: { back?: string | null; next?: string | null; save?: string | null; cancel?: string | null };
  buttons: WizardButton[];
}

export interface WizardSummary {
  id: string;
  name: string;
  description: string | null;
  module: { name: string; displayName: string; singularName: string };
  layout: { id: string; name: string };
  roleIds: string[];
  allowDrafts: boolean;
  isActive: boolean;
  activatedAt: string | null;
  screenCount: number;
  /** What keeps it from being switched on (empty when ready). */
  problems: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Wizard extends WizardSummary {
  screens: WizardScreen[];
  /** The sections of the wizard's layout: the fields screens can use. */
  layoutSections: LayoutSectionDef[];
}

/** The wizard a person uses for a module (GET /modules/{name}/wizard). */
export interface MyWizard {
  id: string;
  name: string;
  description: string | null;
  layout: { id: string; name: string };
  allowDrafts: boolean;
  screens: WizardScreen[];
}

/** A half-filled new record (WIZ-11). */
export interface WizardDraft {
  id: string;
  title: string;
  wizard: { id: string; name: string; isActive: boolean } | null;
  screen: { id: string; name: string } | null;
  values: RecordData;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}


// ---------------------------------------------------------------------------
// Layout rules and validation rules (Phase 23, AUT-11 … AUT-20)
// ---------------------------------------------------------------------------

export interface RuleBranch {
  match: 'all' | 'any';
  conditions: ViewFilter[];
  showFields: string[];
  showSections: string[];
  requireFields: string[];
}

export interface LayoutRuleDef {
  id: string;
  name: string;
  field: string;
  branches: RuleBranch[];
}

export interface LayoutRule extends LayoutRuleDef {
  description: string | null;
  module: { name: string; displayName: string; singularName: string };
  layout: { id: string; name: string };
  fieldLabel: string;
  summary: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export const CHECK_OPS = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'contains', 'not_contains', 'pattern', 'min_length', 'max_length', 'not_empty'] as const;
export type CheckOp = (typeof CHECK_OPS)[number];
export type CheckKind = 'value' | 'field' | 'today';

export interface RuleCheck {
  op: CheckOp;
  kind: CheckKind;
  value: string;
}

export interface ValidationRuleDef {
  id: string;
  name: string;
  field: string;
  message: string;
  match: 'all' | 'any';
  conditions: ViewFilter[];
  checks: RuleCheck[];
}

export interface ValidationRule extends ValidationRuleDef {
  description: string | null;
  module: { name: string; displayName: string; singularName: string };
  fieldLabel: string;
  summary: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------- Assignment rules (Phase 24)

export interface AssignmentEntry {
  id: string;
  name: string | null;
  match: 'all' | 'any';
  conditions: ViewFilter[];
  users: { userId: string; name: string; paused: boolean; active: boolean }[];
  roles: { id: string; displayName: string }[];
  /** The full order of the rotation; `unavailable` says why someone is skipped now. */
  rotation: { userId: string; name: string; unavailable: 'paused' | 'inactive' | 'no_access' | null; via: string | null }[];
  next: { userId: string; name: string } | null;
  summary: string;
}

export interface AssignmentRule {
  id: string;
  name: string;
  description: string | null;
  module: { name: string; displayName: string; singularName: string };
  isActive: boolean;
  entries: AssignmentEntry[];
  assignedLast30Days: number;
  createdAt: string;
  updatedAt: string;
  /** On a get: records assigned in the last 30 days. */
  stats?: { byUser: { userId: string; name: string; count: number }[]; byEntry: { entryId: string; count: number }[] };
  /** On a save: the module's rule that was switched off. */
  switchedOff?: string[];
}

export interface AssignmentHistoryItem {
  id: string;
  record: { id: string; module: string; title: string | null };
  user: { id: string; name: string };
  entry: { id: string; name: string } | null;
  via: 'create' | 'bulk' | 'workflow';
  createdAt: string;
}

export interface BulkAssignResult {
  rule: string | null;
  assigned: number;
  notMatched: string[];
  succeeded: string[];
  failed: { id: string; code: string; message: string }[];
}
