/**
 * Filter by field (UX-19) and list view criteria (UX-18). A filter is the
 * API's `field[op]=value` query syntax as an object; this module maps field
 * types to the operators that make sense for them, converts between filters
 * and URL params, and describes filters in words for chips.
 */
import type { FieldDef, FilterOp, ModuleDef, ViewFilter } from '../api/types';
import { FILTER_OPS } from '../api/types';
import { formatDate, formatDateTime, formatValue, isoToLocalInput } from './fields';

/** How a filter's value is entered. */
export type ValueKind = 'text' | 'number' | 'date' | 'datetime' | 'time' | 'values' | 'boolean' | 'user' | 'reference' | 'none';

/** Operators as users see them. "empty" and "not empty" share the API's `empty` operator. */
export type UiOp = Exclude<FilterOp, 'empty'> | 'empty' | 'notempty';

export interface OperatorDef {
  op: UiOp;
  label: string;
  value: ValueKind;
}

/** Something a list can be filtered on: a field, or the owner / created / modified columns. */
export interface FilterTarget {
  name: string;
  label: string;
  field?: FieldDef;
  operators: OperatorDef[];
}

const EMPTY: OperatorDef[] = [
  { op: 'empty', label: 'is empty', value: 'none' },
  { op: 'notempty', label: 'is not empty', value: 'none' },
];

function operatorsFor(field: FieldDef): OperatorDef[] {
  switch (field.type) {
    case 'text':
    case 'textarea':
    case 'email':
    case 'phone':
    case 'url':
      return [
        { op: 'contains', label: 'contains', value: 'text' },
        { op: 'eq', label: 'is', value: 'text' },
        { op: 'ne', label: 'is not', value: 'text' },
        ...EMPTY,
      ];
    case 'integer':
    case 'decimal':
    case 'currency':
      return [
        { op: 'eq', label: 'equals', value: 'number' },
        { op: 'ne', label: 'does not equal', value: 'number' },
        { op: 'gt', label: 'is greater than', value: 'number' },
        { op: 'gte', label: 'is at least', value: 'number' },
        { op: 'lt', label: 'is less than', value: 'number' },
        { op: 'lte', label: 'is at most', value: 'number' },
        ...EMPTY,
      ];
    case 'date':
    case 'time': {
      const value = field.type;
      return [
        { op: 'eq', label: 'is', value },
        { op: 'ne', label: 'is not', value },
        { op: 'lt', label: 'is before', value },
        { op: 'lte', label: 'is on or before', value },
        { op: 'gt', label: 'is after', value },
        { op: 'gte', label: 'is on or after', value },
        ...EMPTY,
      ];
    }
    case 'datetime':
      return [{ op: 'gt', label: 'is after', value: 'datetime' }, { op: 'lt', label: 'is before', value: 'datetime' }, ...EMPTY];
    case 'picklist':
      return [{ op: 'eq', label: 'is any of', value: 'values' }, { op: 'ne', label: 'is none of', value: 'values' }, ...EMPTY];
    case 'multipicklist':
      return [{ op: 'eq', label: 'includes any of', value: 'values' }, { op: 'ne', label: 'includes none of', value: 'values' }, ...EMPTY];
    case 'boolean':
      return [{ op: 'eq', label: 'is', value: 'boolean' }];
    case 'user':
      return [{ op: 'eq', label: 'is', value: 'user' }, { op: 'ne', label: 'is not', value: 'user' }, ...EMPTY];
    case 'reference':
      return [{ op: 'eq', label: 'is', value: 'reference' }, ...EMPTY];
    default:
      return EMPTY;
  }
}

const TIMESTAMP_OPS: OperatorDef[] = [
  { op: 'eq', label: 'is on', value: 'date' },
  { op: 'gte', label: 'is on or after', value: 'date' },
  { op: 'lt', label: 'is before', value: 'date' },
];

export const SYSTEM_TARGETS: FilterTarget[] = [
  { name: 'ownerId', label: 'Owner', operators: [{ op: 'eq', label: 'is', value: 'user' }, { op: 'ne', label: 'is not', value: 'user' }] },
  { name: 'createdAt', label: 'Created', operators: TIMESTAMP_OPS },
  { name: 'updatedAt', label: 'Last modified', operators: TIMESTAMP_OPS },
];

/** Every field of the module (labels A–Z), then owner, created and modified. */
export function filterTargets(module: ModuleDef): FilterTarget[] {
  const fields = [...module.fields]
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((f) => ({ name: f.name, label: f.label, field: f, operators: operatorsFor(f) }));
  return [...fields, ...SYSTEM_TARGETS];
}

export const targetOf = (module: ModuleDef, name: string) => filterTargets(module).find((t) => t.name === name);

// ---------------------------------------------------------------------------
// Relative periods (the API's relativePeriod): "this month", "last 30 days"…
// ---------------------------------------------------------------------------

export const RELATIVE_PERIODS: { value: string; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'this_week', label: 'This week' },
  { value: 'last_week', label: 'Last week' },
  { value: 'next_week', label: 'Next week' },
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'next_month', label: 'Next month' },
  { value: 'this_quarter', label: 'This quarter' },
  { value: 'last_quarter', label: 'Last quarter' },
  { value: 'next_quarter', label: 'Next quarter' },
  { value: 'this_year', label: 'This year' },
  { value: 'last_year', label: 'Last year' },
  { value: 'next_year', label: 'Next year' },
  { value: 'last_7_days', label: 'Last 7 days' },
  { value: 'last_30_days', label: 'Last 30 days' },
  { value: 'last_90_days', label: 'Last 90 days' },
  { value: 'next_7_days', label: 'Next 7 days' },
  { value: 'next_30_days', label: 'Next 30 days' },
];
const N_DAYS_RE = /^(last|next)_(\d{1,3})_days$/;

/** "This month", "Last 45 days", or null when the value is not a relative period. */
export function relativeLabel(value: string): string | null {
  const known = RELATIVE_PERIODS.find((p) => p.value === value);
  if (known) return known.label;
  const m = N_DAYS_RE.exec(value);
  return m ? `${m[1] === 'last' ? 'Last' : 'Next'} ${m[2]} days` : null;
}

// ---------------------------------------------------------------------------
// Drafts: what the filter editor holds while the user types
// ---------------------------------------------------------------------------

export interface FilterDraft {
  field: string;
  op: UiOp | '';
  /** Inputs' raw value. Lists of picklist values are comma-separated. */
  value: string;
  /** Display name of a user or record value. */
  label?: string;
}

export const emptyDraft = (): FilterDraft => ({ field: '', op: '', value: '' });

export function filterToDraft(module: ModuleDef, f: ViewFilter): FilterDraft {
  const op: UiOp = f.op === 'empty' ? (f.value === 'false' ? 'notempty' : 'empty') : f.op;
  const target = targetOf(module, f.field);
  const kind = target?.operators.find((o) => o.op === op)?.value;
  const value = kind === 'datetime' && f.value && !relativeLabel(f.value) ? isoToLocalInput(f.value) : f.value;
  return { field: f.field, op, value: op === 'empty' || op === 'notempty' ? '' : value, label: valueLabels.get(f.value) };
}

/** The filter a draft stands for, or null while it is incomplete. */
export function draftToFilter(module: ModuleDef, d: FilterDraft): ViewFilter | null {
  const target = targetOf(module, d.field);
  const op = target?.operators.find((o) => o.op === d.op);
  if (!target || !op) return null;
  if (op.op === 'empty' || op.op === 'notempty') return { field: d.field, op: 'empty', value: op.op === 'empty' ? 'true' : 'false' };
  const value = d.value.trim();
  if (!value) return null;
  if (op.value === 'number' && Number.isNaN(Number(value))) return null;
  if (d.label) valueLabels.set(value, d.label);
  if (relativeLabel(value)) return { field: d.field, op: op.op, value };
  if (op.value === 'datetime') {
    const at = new Date(value);
    return Number.isNaN(at.getTime()) ? null : { field: d.field, op: op.op, value: at.toISOString() };
  }
  return { field: d.field, op: op.op, value };
}

/**
 * Names of users and records picked as filter values, by id, so chips can say
 * "Owner is Ada Admin" instead of showing an id. Filled as values are picked.
 */
const valueLabels = new Map<string, string>();
export const rememberValueLabel = (id: string, label: string) => valueLabels.set(id, label);

// ---------------------------------------------------------------------------
// URL params and descriptions
// ---------------------------------------------------------------------------

/** Query params that are not filters. */
export const RESERVED_PARAMS = new Set(['page', 'limit', 'sort', 'search', 'scope', 'view', 'drafts']);
const KEY_RE = /^([A-Za-z][A-Za-z0-9_]*)(?:\[([a-z]+)\])?$/;

export const filterParamKey = (f: Pick<ViewFilter, 'field' | 'op'>) => (f.op === 'eq' ? f.field : `${f.field}[${f.op}]`);

/** Filters in the URL (`status=New`, `amount[gte]=100`) that apply to this module. */
export function filtersFromParams(module: ModuleDef, params: URLSearchParams): ViewFilter[] {
  const out: ViewFilter[] = [];
  params.forEach((value, key) => {
    if (RESERVED_PARAMS.has(key)) return;
    const m = KEY_RE.exec(key);
    if (!m || !targetOf(module, m[1]!)) return;
    const op = (m[2] ?? 'eq') as FilterOp;
    if ((FILTER_OPS as readonly string[]).includes(op)) out.push({ field: m[1]!, op, value });
  });
  return out;
}

function describeValue(target: FilterTarget, kind: ValueKind, value: string): string {
  const relative = (kind === 'date' || kind === 'datetime') && relativeLabel(value);
  if (relative) return relative.toLowerCase();
  if (kind === 'user') return value === 'me' ? 'me' : (valueLabels.get(value) ?? 'selected user');
  if (kind === 'reference') return valueLabels.get(value) ?? 'selected record';
  if (kind === 'boolean') return value === 'true' ? 'Yes' : 'No';
  if (kind === 'values') return value.split(',').map((v) => v.trim()).filter(Boolean).join(', ');
  if (kind === 'number') return Number(value).toLocaleString();
  if (kind === 'datetime') return formatDateTime(value);
  if (kind === 'date' && !target.field) return formatDate(`${value}T00:00:00`);
  if (target.field && kind !== 'text') return formatValue(target.field, value);
  return `“${value}”`;
}

/** "Lead Status is any of New, Contacted", "Amount is at least $1,000.00", "Owner is me". */
export function describeFilter(module: ModuleDef, f: ViewFilter): string {
  const target = targetOf(module, f.field);
  if (!target) return `${f.field} ${f.op} ${f.value}`;
  const d = filterToDraft(module, f);
  const op = target.operators.find((o) => o.op === d.op);
  if (!op) return `${target.label} ${f.op} ${f.value}`;
  return op.value === 'none' ? `${target.label} ${op.label}` : `${target.label} ${op.label} ${describeValue(target, op.value, f.value)}`;
}
