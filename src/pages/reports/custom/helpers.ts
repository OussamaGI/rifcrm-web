/**
 * Custom report helpers: related-module candidates, column options and value
 * formatting. Rules mirror rifcrm-api/src/modules/reports/custom/definition.ts.
 */
import type {
  FieldDef,
  ModuleDef,
  RelationKey,
  ReportCell,
  ReportColumnRef,
  ReportDefinition,
  ReportInterval,
  ReportRelation,
  ReportSource,
  SummaryFn,
} from '../../../api/types';
import { formatDate, formatDateTime } from '../../../crm/fields';

export const MAX_RELATIONS = 3;
export const MAX_COLUMNS = 30;
export const MAX_GROUPS = 2;
export const MAX_SORT = 3;
export const RELATION_KEYS: RelationKey[] = ['r1', 'r2', 'r3'];

export const NUMERIC_TYPES = new Set(['integer', 'decimal', 'currency']);
const GROUPABLE = new Set(['text', 'email', 'phone', 'url', 'picklist', 'boolean', 'reference', 'user', 'integer', 'date', 'datetime']);
const UNSORTABLE = new Set(['multipicklist', 'textarea']);
export const DATE_TYPES = new Set(['date', 'datetime']);

export const INTERVALS: { value: ReportInterval; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: 'Quarter' },
  { value: 'year', label: 'Year' },
];
export const SUMMARY_FNS: { value: SummaryFn; label: string }[] = [
  { value: 'sum', label: 'Sum' },
  { value: 'avg', label: 'Average' },
  { value: 'min', label: 'Minimum' },
  { value: 'max', label: 'Maximum' },
];

export const emptyDefinition = (module = ''): ReportDefinition => ({ module, relations: [], columns: [], filters: [], groupBy: [], summaries: [], sort: [], showDetails: true });

export const refKey = (c: ReportColumnRef) => `${c.source}.${c.field}`;

// ---------------------------------------------------------------------------
// Related modules
// ---------------------------------------------------------------------------

export interface RelationCandidate {
  kind: ReportRelation['kind'];
  module: string;
  field: string;
  label: string;
}

/**
 * Modules that can be joined to the primary module: parents through its
 * reference fields, and children whose reference fields point to it.
 */
export function relationCandidates(primary: ModuleDef, modules: ModuleDef[]): RelationCandidate[] {
  const byName = new Map(modules.map((m) => [m.name, m]));
  const parents = primary.fields
    .filter((f) => f.type === 'reference')
    .flatMap((f) => (f.options.targetModules ?? []).filter((t) => byName.has(t)).map((t) => ({ kind: 'parent' as const, module: t, field: f.name, label: `${f.label} (${byName.get(t)!.singularName})` })));
  const children = modules.flatMap((m) =>
    m.fields
      .filter((f) => f.type === 'reference' && f.options.targetModules?.includes(primary.name))
      .map((f) => ({ kind: 'child' as const, module: m.name, field: f.name, label: `${m.displayName} (by ${f.label})` })),
  );
  return [...parents, ...children];
}

export const sameRelation = (a: Pick<ReportRelation, 'kind' | 'module' | 'field'>, b: Pick<ReportRelation, 'kind' | 'module' | 'field'>) =>
  a.kind === b.kind && a.module === b.module && a.field === b.field;

// ---------------------------------------------------------------------------
// Sources and columns
// ---------------------------------------------------------------------------

export function sourceModule(def: ReportDefinition, source: ReportSource, modules: ModuleDef[]): ModuleDef | undefined {
  const name = source === 'p' ? def.module : def.relations.find((r) => r.key === source)?.module;
  return modules.find((m) => m.name === name);
}

/** "Opportunities", "Account" (a parent, by its link field) or "Contacts" (a child). */
export function sourceLabel(def: ReportDefinition, source: ReportSource, modules: ModuleDef[]): string {
  const primary = modules.find((m) => m.name === def.module);
  if (source === 'p') return primary?.displayName ?? def.module;
  const rel = def.relations.find((r) => r.key === source);
  if (!rel) return source;
  if (rel.kind === 'parent') return primary?.fields.find((f) => f.name === rel.field)?.label ?? rel.field;
  return modules.find((m) => m.name === rel.module)?.displayName ?? rel.module;
}

export const SYSTEM_COLUMNS = [
  { field: 'owner', label: 'Owner', type: 'user' },
  { field: 'createdAt', label: 'Created', type: 'datetime' },
  { field: 'updatedAt', label: 'Modified', type: 'datetime' },
] as const;

export interface ColumnOption extends ReportColumnRef {
  key: string;
  label: string;
  /** The source's label, for grouping options. */
  group: string;
  type: string;
  def?: FieldDef;
}

/** Every column the report can use, primary module first, then each related module. */
export function columnOptions(def: ReportDefinition, modules: ModuleDef[]): ColumnOption[] {
  const sources: ReportSource[] = ['p', ...def.relations.map((r) => r.key)];
  return sources.flatMap((source) => {
    const m = sourceModule(def, source, modules);
    if (!m) return [];
    const group = sourceLabel(def, source, modules);
    const prefix = source === 'p' ? '' : `${group} › `;
    const fields = [...m.fields].sort((a, b) => a.position - b.position || a.label.localeCompare(b.label));
    return [
      ...fields.map((f) => ({ source, field: f.name, key: `${source}.${f.name}`, label: `${prefix}${f.label}`, group, type: f.type, def: f })),
      ...SYSTEM_COLUMNS.map((c) => ({ source, field: c.field, key: `${source}.${c.field}`, label: `${prefix}${c.label}`, group, type: c.type })),
    ];
  });
}

export const groupable = (o: ColumnOption) => GROUPABLE.has(o.type);
export const sortable = (o: ColumnOption) => !UNSORTABLE.has(o.type);
export const summable = (o: ColumnOption) => NUMERIC_TYPES.has(o.type);
export const isDateOption = (o: ColumnOption) => DATE_TYPES.has(o.type);

/** Sums and averages of primary or parent fields repeat once per child row. */
export function summaryAllowed(def: ReportDefinition, source: ReportSource, fn: SummaryFn) {
  const child = def.relations.find((r) => r.kind === 'child');
  return !child || source === child.key || fn === 'min' || fn === 'max';
}

/**
 * Drops everything that refers to a source that no longer exists (after a
 * related module is removed) and renumbers nothing: keys stay stable.
 */
export function withoutSource(def: ReportDefinition, key: RelationKey): ReportDefinition {
  const keep = (c: ReportColumnRef) => c.source !== key;
  return {
    ...def,
    relations: def.relations.filter((r) => r.key !== key),
    columns: def.columns.filter(keep),
    filters: def.filters.filter(keep),
    groupBy: def.groupBy.filter(keep),
    summaries: def.summaries.filter(keep),
    sort: def.sort.filter(keep),
  };
}

export const nextRelationKey = (def: ReportDefinition) => RELATION_KEYS.find((k) => !def.relations.some((r) => r.key === k));

// ---------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
export const formatNumber = (n: number | null | undefined) => (n === null || n === undefined ? '' : numberFormat.format(n));

/** A report cell as text (references and users by name). */
export function formatCell(type: string, value: ReportCell): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'object' && !Array.isArray(value)) return value.title ?? 'Restricted record';
  if (Array.isArray(value)) return value.join(', ');
  switch (type) {
    case 'boolean':
      return value ? 'Yes' : 'No';
    case 'date': {
      const [y, m, d] = String(value).split('-').map(Number);
      return formatDate(new Date(y!, m! - 1, d).toISOString());
    }
    case 'datetime':
      return formatDateTime(String(value));
    case 'integer':
    case 'decimal':
    case 'currency':
      return formatNumber(Number(value));
    default:
      return String(value);
  }
}

const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' });
const dayFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** A group's key as text: periods by name ("Dec 2026", "Q4 2026"), empty as "(empty)". */
export function formatGroupKey(type: string, interval: ReportInterval | null, value: ReportCell): string {
  if (value === null || value === undefined || value === '') return '(empty)';
  if (interval && typeof value === 'string') {
    const [y, m, d] = value.split('-').map(Number) as [number, number, number];
    const date = new Date(y, m - 1, d);
    switch (interval) {
      case 'year': return String(y);
      case 'quarter': return `Q${Math.floor((m - 1) / 3) + 1} ${y}`;
      case 'month': return monthFormat.format(date);
      case 'week': return `Week of ${dayFormat.format(date)}`;
      default: return dayFormat.format(date);
    }
  }
  return formatCell(type, value) || '(empty)';
}

export const summaryLabel = (fn: SummaryFn, label: string) => `${SUMMARY_FNS.find((f) => f.value === fn)!.label} of ${label}`;
