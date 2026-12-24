import type { LayoutDef, Role } from '../../api/types';

/**
 * Which roles create records in each layout of a module (UX-24): a new record
 * belongs to its creator's layout, the custom layout assigned to their role or
 * else the standard layout. (Someone with several roles gets the oldest of
 * their layouts; this is per role, which is what admins assign.)
 */
export function rolesByLayout(layouts: LayoutDef[], roles: Role[], module: string): Map<string, Role[]> {
  const custom = layouts.filter((l) => !l.isStandard).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const out = new Map<string, Role[]>(layouts.map((l) => [l.id, []]));
  // Only roles that can create records of the module put new records in a layout.
  const creators = roles.filter((r) => r.permissions.some((p) => p === '*' || p === `${module}:*` || p === `${module}:create`));
  for (const role of creators) {
    const layout = custom.find((l) => l.roleIds.includes(role.id));
    const id = layout?.id ?? layouts.find((l) => l.isStandard)?.id ?? 'standard';
    out.get(id)?.push(role);
  }
  return out;
}

export const roleList = (roles: Role[]) => roles.map((r) => r.displayName).join(', ');
