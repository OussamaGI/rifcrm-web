import type { ScopeResource } from '../../../api/types';
import { hasPermission } from '../../../utils/permissions';

export const ACTION_ORDER = ['create', 'read', 'update', 'delete', 'export', 'view_all', 'invoke'] as const;
export const ACTION_LABELS: Record<string, string> = { create: 'Create', read: 'Read', update: 'Edit', delete: 'Delete', export: 'Export', view_all: 'See all', invoke: 'Call' };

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

/** The consent page apps send people to (authorization code flow). */
export const authorizeUrl = () => `${window.location.origin}/oauth/authorize`;

export const TYPE_LABELS = { server: 'Server', public: 'Browser / mobile' } as const;

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Lines of a text box, trimmed, without blanks. */
export const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

/**
 * Mirrors the API's rules (rifcrm-api/src/modules/api-apps/origins.ts): HTTPS,
 * or HTTP on localhost; redirect URIs without a #fragment; origins without a path.
 * Returns the first problem, or null.
 */
export function addressProblem(list: string[], kind: 'redirect' | 'origin'): string | null {
  if (list.length > 10) return 'Up to 10';
  for (const value of list) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return `"${value}" is not a full address`;
    }
    if (!(url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK.has(url.hostname)))) return `"${value}" must use https:// (http:// only for localhost)`;
    if (kind === 'redirect' && value.includes('#')) return `"${value}" cannot contain a #fragment`;
    if (kind === 'origin' && url.origin !== value.replace(/\/$/, '')) return `"${value}" must be only the scheme, host and port, without a path`;
  }
  return null;
}
