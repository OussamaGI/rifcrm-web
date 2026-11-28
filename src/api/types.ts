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
  group: 'system' | 'crm';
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
