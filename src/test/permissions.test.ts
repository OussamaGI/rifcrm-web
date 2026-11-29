import { hasPermission } from '../utils/permissions';
import { compact, effectivePermissions, expand } from '../pages/admin/permissionMatrix';
import type { PermissionResource, Role } from '../api/types';

const catalog: PermissionResource[] = [
  { resource: 'users', label: 'Users', group: 'system', actions: ['create', 'read', 'update'] },
  { resource: 'leads', label: 'Leads', group: 'crm', actions: ['create', 'read', 'update', 'delete', 'export'] },
];

const role = (id: string, permissions: string[], parentId: string | null = null) => ({ id, permissions, parentId }) as Role;

describe('hasPermission', () => {
  it('matches exact and wildcard grants', () => {
    expect(hasPermission(['users:read'], 'users:read')).toBe(true);
    expect(hasPermission(['users:*'], 'users:update')).toBe(true);
    expect(hasPermission(['*'], 'x:y')).toBe(true);
    expect(hasPermission(['users:read'], 'users:update')).toBe(false);
    expect(hasPermission(undefined, 'users:read')).toBe(false);
  });
});

describe('permission matrix helpers', () => {
  it('expands wildcards into concrete cells', () => {
    expect([...expand(['users:*'], catalog)].sort()).toEqual(['users:create', 'users:read', 'users:update']);
    expect(expand(['*'], catalog).size).toBe(8);
  });

  it('compacts full rows to resource wildcards', () => {
    const sel = new Set(['users:create', 'users:read', 'users:update', 'leads:read']);
    expect(compact(sel, catalog)).toEqual(['leads:read', 'users:*']);
  });

  it('resolves inherited permissions and survives cycles', () => {
    const roles = [role('a', ['users:read'], 'b'), role('b', ['leads:read'], 'a')];
    expect(effectivePermissions('a', roles).sort()).toEqual(['leads:read', 'users:read']);
    expect(effectivePermissions(null, roles)).toEqual([]);
  });
});
