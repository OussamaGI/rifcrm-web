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
  createdBy: RecordUser | null;
  updatedBy: RecordUser | null;
  createdAt: string;
  updatedAt: string;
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
  type: 'record.assigned' | 'record.reminder';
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

