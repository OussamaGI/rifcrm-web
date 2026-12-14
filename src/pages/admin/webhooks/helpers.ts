import type { ModuleDef, Webhook, WebhookDeliveryStatus } from '../../../api/types';
import { formatWhen } from '../apiApps/helpers';

export const MAX_WEBHOOKS_PER_APP = 5;
export const MAX_PARAMS = 50;
export const MAX_HEADERS = 10;

export const EVENT_LABELS: Record<Webhook['events'][number], string> = { created: 'Created', updated: 'Updated', deleted: 'Deleted' };

export const STATUS_CHIPS: Record<WebhookDeliveryStatus, { label: string; color: 'success' | 'error' | 'warning' | 'default' | 'info' }> = {
  delivered: { label: 'Delivered', color: 'success' },
  failed: { label: 'Failed', color: 'error' },
  skipped: { label: 'Skipped', color: 'default' },
  pending: { label: 'Pending', color: 'info' },
  sending: { label: 'Sending', color: 'info' },
};

/** The last delivery as a chip: a pending one that was tried is failing and waiting to retry. */
export function lastDeliveryChip(last: NonNullable<Webhook['lastDelivery']>) {
  const retrying = last.status === 'pending';
  return {
    color: retrying ? ('warning' as const) : STATUS_CHIPS[last.status].color,
    label: `Last: ${retrying ? 'failed, retrying' : STATUS_CHIPS[last.status].label.toLowerCase()}${last.responseStatus ? ` (${last.responseStatus})` : ''} · ${formatWhen(last.lastAttemptAt)}`,
  };
}

/** Values every custom payload can use besides the module's fields. Mirrors SYSTEM_PARAM_FIELDS in rifcrm-api/src/modules/webhooks/params.ts. */
export const SYSTEM_PARAM_FIELDS = [
  { name: 'record.id', label: 'Record ID' },
  { name: 'record.title', label: 'Record title' },
  { name: 'record.link', label: 'Link to the record' },
  { name: 'owner.id', label: 'Owner ID' },
  { name: 'owner.name', label: 'Owner name' },
  { name: 'owner.email', label: 'Owner email' },
  { name: 'organization.name', label: 'Organization name' },
  { name: 'event.type', label: 'Event type' },
  { name: 'event.occurredAt', label: 'Time of the change' },
  { name: 'event.changes', label: 'Changed fields' },
] as const;

/** Fields a parameter can take: the module's own, then the system values. */
export const paramFields = (m: ModuleDef) => [
  ...m.fields.map((f) => ({ name: f.name, label: f.label, group: m.displayName })),
  ...SYSTEM_PARAM_FIELDS.map((f) => ({ ...f, group: 'Record and event' })),
];

export const MERGE_RE = /\{\{\s*([A-Za-z][A-Za-z0-9_.]*)\s*\}\}/g;

/** Merge fields a text uses that the module does not offer. */
export const unknownMerges = (m: ModuleDef, text: string) => {
  const known = new Set(paramFields(m).map((f) => f.name));
  return [...text.matchAll(MERGE_RE)].map((x) => x[1]!).filter((n) => !known.has(n));
};

/** Headers RifCRM sets itself. Mirrors headersSchema in rifcrm-api/src/modules/webhooks/params.ts. */
const RESERVED_HEADERS = new Set(['host', 'content-type', 'content-length', 'user-agent', 'transfer-encoding', 'connection', 'keep-alive', 'expect', 'upgrade', 'te', 'trailer', 'cookie']);
export function headerNameProblem(name: string): string | null {
  const n = name.trim();
  if (!n) return 'Enter a header name';
  if (!/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(n)) return 'Use letters, digits and - only';
  const lower = n.toLowerCase();
  if (RESERVED_HEADERS.has(lower) || lower.startsWith('rifcrm-') || lower.startsWith('proxy-')) return 'RifCRM sets this header itself';
  return null;
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Mirrors the API: https, or http://localhost while developing (the API refuses it in production). */
export function webhookUrlProblem(value: string): string | null {
  if (!value.trim()) return 'Enter the address that receives the events';
  try {
    const u = new URL(value.trim());
    if (u.protocol === 'https:' || (u.protocol === 'http:' && LOOPBACK.has(u.hostname))) return u.hash ? 'Remove the #fragment' : null;
    return 'Use an https:// address';
  } catch {
    return 'Enter a full address, such as https://example.com/rifcrm/events';
  }
}

/** "Leads", "Leads, Contacts" or "All modules". */
export const describeModules = (h: Pick<Webhook, 'modules'>, modules: ModuleDef[] | undefined) =>
  h.modules.includes('*') ? 'All modules' : h.modules.map((n) => modules?.find((m) => m.name === n)?.displayName ?? n).join(', ');

export const describeEvents = (h: Pick<Webhook, 'events'>) => h.events.map((e) => EVENT_LABELS[e].toLowerCase()).join(', ');
