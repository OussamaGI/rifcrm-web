import type { ScopeResource } from '../../../api/types';
import { hasPermission } from '../../../utils/permissions';

export const ACTION_ORDER = ['create', 'read', 'update', 'delete', 'export', 'view_all'] as const;
export const ACTION_LABELS: Record<string, string> = { create: 'Create', read: 'Read', update: 'Edit', delete: 'Delete', export: 'Export', view_all: 'See all' };

export const SCOPE_GROUPS: { group: ScopeResource['group']; title: string }[] = [
  { group: 'system', title: 'General' },
  { group: 'crm', title: 'Standard modules' },
  { group: 'custom', title: 'Custom modules' },
];

/** Readable summary of scopes, one entry per resource, e.g. "Leads: all" or "Contacts: read, export". */
export function describeScopes(scopes: string[], catalog: ScopeResource[]): string[] {
  if (scopes.includes('*')) return ['Everything, including future modules'];
  return catalog.flatMap(({ resource, label, actions }) => {
    const granted = actions.filter((a) => hasPermission(scopes, `${resource}:${a}`));
    if (!granted.length) return [];
    return [`${label}: ${granted.length === actions.length && actions.length > 1 ? 'all' : granted.map((a) => ACTION_LABELS[a]?.toLowerCase() ?? a).join(', ')}`];
  });
}

/** Where apps ask for tokens. */
export const tokenUrl = () => `${window.location.origin}/api/v1/oauth/token`;
export const apiBaseUrl = () => `${window.location.origin}/api/v1`;

export const formatWhen = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : 'Never');
