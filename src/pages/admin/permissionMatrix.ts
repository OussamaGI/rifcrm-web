import type { PermissionResource, Role } from '../../api/types';
import { hasPermission } from '../../utils/permissions';

/** Effective permissions of a role, following parent links (cycle-safe). */
export function effectivePermissions(roleId: string | null | undefined, roles: Role[]): string[] {
  const byId = new Map(roles.map((r) => [r.id, r]));
  const out = new Set<string>();
  const seen = new Set<string>();
  for (let cur = roleId ? byId.get(roleId) : undefined; cur && !seen.has(cur.id); cur = cur.parentId ? byId.get(cur.parentId) : undefined) {
    seen.add(cur.id);
    cur.permissions.forEach((p) => out.add(p));
  }
  return [...out];
}

/** Expands wildcards into concrete permissions from the catalog. */
export function expand(perms: string[], catalog: PermissionResource[]): Set<string> {
  const out = new Set<string>();
  for (const { resource, actions } of catalog) {
    for (const a of actions) if (hasPermission(perms, `${resource}:${a}`)) out.add(`${resource}:${a}`);
  }
  return out;
}

/** Collapses fully-granted resources to "resource:*" for compact storage. */
export function compact(selected: Set<string>, catalog: PermissionResource[]): string[] {
  const out: string[] = [];
  for (const { resource, actions } of catalog) {
    const granted = actions.filter((a) => selected.has(`${resource}:${a}`));
    if (granted.length === actions.length) out.push(`${resource}:*`);
    else granted.forEach((a) => out.push(`${resource}:${a}`));
  }
  return out.sort();
}
