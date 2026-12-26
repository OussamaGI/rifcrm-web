/**
 * Layout rules and validation rules in forms (AUT-13, AUT-17). Mirrors
 * `rifcrm-api/src/modules/rules/conditions.ts` and `definitions.ts`: the
 * server stays the authority, this only shows the same answers before saving.
 * Change both together.
 */
import { useMemo } from 'react';
import { useWatch, type Control, type FieldErrors, type Resolver } from 'react-hook-form';
import type { CrmRecord, FieldDef, FilterOp, LayoutRuleDef, ModuleDef, RecordData, RuleBranch, RuleCheck, ViewFilter } from '../api/types';
import { fromFormValue, type FormValue } from './fields';

type Values = Record<string, FormValue>;

const TEXT = new Set(['text', 'textarea', 'email', 'phone', 'url']);
const NUMERIC = new Set(['integer', 'decimal', 'currency']);
export const isEmptyValue = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
const list = (value: string) => value.split(',').map((v) => v.trim()).filter(Boolean);

// ---------------------------------------------------------------------------
// Relative periods (the API's relativePeriod)
// ---------------------------------------------------------------------------

const utcDay = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
const addDays = (d: Date, n: number) => utcDay(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n);
const PERIODS = new Set(['this_week', 'last_week', 'next_week', 'this_month', 'last_month', 'next_month', 'this_quarter', 'last_quarter', 'next_quarter', 'this_year', 'last_year', 'next_year']);

export function relativePeriod(token: string, now = new Date()): { start: Date; end: Date } | null {
  const today = utcDay(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  const nDays = /^(last|next)_(\d{1,3})_days$/.exec(token);
  if (nDays) {
    const n = Number(nDays[2]);
    if (n < 1 || n > 365) return null;
    return nDays[1] === 'last' ? { start: addDays(today, 1 - n), end: addDays(today, 1) } : { start: today, end: addDays(today, n) };
  }
  if (token === 'today') return { start: today, end: addDays(today, 1) };
  if (token === 'yesterday') return { start: addDays(today, -1), end: today };
  if (token === 'tomorrow') return { start: addDays(today, 1), end: addDays(today, 2) };
  if (!PERIODS.has(token)) return null;
  const [when, unit] = token.split('_');
  const shift = when === 'last' ? -1 : when === 'next' ? 1 : 0;
  if (unit === 'week') {
    const monday = addDays(today, -((today.getUTCDay() + 6) % 7) + 7 * shift);
    return { start: monday, end: addDays(monday, 7) };
  }
  if (unit === 'month') return { start: utcDay(y, m + shift, 1), end: utcDay(y, m + shift + 1, 1) };
  if (unit === 'quarter') {
    const q = Math.floor(m / 3) * 3 + 3 * shift;
    return { start: utcDay(y, q, 1), end: utcDay(y, q + 3, 1) };
  }
  return { start: utcDay(y + shift, 0, 1), end: utcDay(y + shift + 1, 0, 1) };
}

// ---------------------------------------------------------------------------
// Conditions
// ---------------------------------------------------------------------------

const isDateType = (f: FieldDef) => f.type === 'date' || f.type === 'datetime';
const dayText = (f: FieldDef, d: Date) => (f.type === 'date' ? d.toISOString().slice(0, 10) : d.toISOString());

export function compare(field: FieldDef, a: unknown, b: unknown): number | null {
  if (isEmptyValue(a) || isEmptyValue(b)) return null;
  if (NUMERIC.has(field.type)) {
    const x = Number(a);
    const y = Number(b);
    return Number.isFinite(x) && Number.isFinite(y) ? x - y : null;
  }
  if (field.type === 'datetime') {
    const x = Date.parse(String(a));
    const y = Date.parse(String(b));
    return Number.isNaN(x) || Number.isNaN(y) ? null : x - y;
  }
  const x = String(a);
  const y = String(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

function equals(field: FieldDef, value: unknown, raw: string): boolean {
  if (isEmptyValue(value)) return false;
  if (field.type === 'multipicklist') return Array.isArray(value) && value.includes(raw);
  if (TEXT.has(field.type)) return String(value).toLowerCase() === raw.toLowerCase();
  if (NUMERIC.has(field.type)) return Number(value) === Number(raw);
  if (field.type === 'boolean') return value === (raw === 'true');
  if (field.type === 'datetime') return String(value).slice(0, 10) === raw.slice(0, 10) || compare(field, value, raw) === 0;
  return String(value) === raw;
}

export function valueMatches(field: FieldDef, op: FilterOp, raw: string, value: unknown, now = new Date()): boolean {
  if (op === 'empty') return raw === 'false' ? !isEmptyValue(value) : isEmptyValue(value);
  if (isDateType(field) && op !== 'contains') {
    const period = relativePeriod(raw, now);
    if (period) {
      if (isEmptyValue(value)) return op === 'ne';
      const start = dayText(field, period.start);
      const end = dayText(field, period.end);
      const v = String(value);
      const inside = v >= start && v < end;
      switch (op) {
        case 'eq': return inside;
        case 'ne': return !inside;
        case 'gt': return v >= end;
        case 'gte': return v >= start;
        case 'lt': return v < start;
        case 'lte': return v < end;
      }
    }
  }
  switch (op) {
    case 'eq': return list(raw).some((r) => equals(field, value, r));
    case 'ne': return !list(raw).some((r) => equals(field, value, r));
    case 'contains': return TEXT.has(field.type) && !isEmptyValue(value) && String(value).toLowerCase().includes(raw.toLowerCase());
    default: {
      if (!NUMERIC.has(field.type) && !['date', 'datetime', 'time'].includes(field.type)) return false;
      const c = compare(field, value, raw);
      if (c === null) return false;
      return op === 'gt' ? c > 0 : op === 'gte' ? c >= 0 : op === 'lt' ? c < 0 : c <= 0;
    }
  }
}

export function conditionsMatch(module: ModuleDef, conditions: ViewFilter[], match: 'all' | 'any', data: RecordData, now = new Date()): boolean {
  if (!conditions.length) return true;
  const one = (c: ViewFilter) => {
    const field = module.fields.find((f) => f.name === c.field);
    return field ? valueMatches(field, c.op, c.value, data[c.field], now) : false;
  };
  return match === 'any' ? conditions.some(one) : conditions.every(one);
}

const OP_WORDS: Record<FilterOp, string> = { eq: 'is', ne: 'is not', gt: 'is after', gte: 'is on or after', lt: 'is before', lte: 'is on or before', contains: 'contains', empty: 'is empty' };
const NUMBER_WORDS: Partial<Record<FilterOp, string>> = { gt: 'is greater than', gte: 'is at least', lt: 'is less than', lte: 'is at most' };

export function describeCondition(module: ModuleDef, c: ViewFilter): string {
  const field = module.fields.find((f) => f.name === c.field);
  const label = field?.label ?? c.field;
  if (c.op === 'empty') return `${label} ${c.value === 'false' ? 'is not empty' : 'is empty'}`;
  const words = (field && NUMERIC.has(field.type) && NUMBER_WORDS[c.op]) || OP_WORDS[c.op];
  const values = c.op === 'eq' || c.op === 'ne' ? list(c.value) : [c.value];
  const shown = values.map((v) => v.replace(/_/g, ' ')).join(', ');
  return `${label} ${values.length > 1 && c.op === 'eq' ? 'is any of' : values.length > 1 ? 'is none of' : words} ${shown}`;
}

export const describeConditions = (module: ModuleDef, conditions: ViewFilter[], match: 'all' | 'any') =>
  conditions.map((c) => describeCondition(module, c)).join(match === 'any' ? ' or ' : ' and ');

// ---------------------------------------------------------------------------
// Layout rules
// ---------------------------------------------------------------------------

const sectionFields = (sections: { name: string; fields: string[] }[], name: string) => sections.find((s) => s.name.toLowerCase() === name.toLowerCase())?.fields ?? [];

export function controlledBy(rule: Pick<LayoutRuleDef, 'branches'>, sections: { name: string; fields: string[] }[]): Set<string> {
  const out = new Set<string>();
  for (const b of rule.branches) {
    b.showFields.forEach((f) => out.add(f));
    b.showSections.forEach((s) => sectionFields(sections, s).forEach((f) => out.add(f)));
  }
  return out;
}

export interface LayoutState {
  hidden: Set<string>;
  required: Map<string, { rule: LayoutRuleDef; branch: RuleBranch }>;
}

export function evaluateLayout(module: ModuleDef, rules: LayoutRuleDef[], data: RecordData, now = new Date()): LayoutState {
  const always = new Set(module.fields.filter((f) => f.required).map((f) => f.name));
  const controlled = new Set<string>();
  const shown = new Set<string>();
  const required = new Map<string, { rule: LayoutRuleDef; branch: RuleBranch }>();
  for (const rule of rules) {
    controlledBy(rule, module.sections).forEach((f) => !always.has(f) && controlled.add(f));
    const branch = rule.branches.find((b) => conditionsMatch(module, b.conditions, b.match, data, now));
    if (!branch) continue;
    controlledBy({ branches: [branch] }, module.sections).forEach((f) => shown.add(f));
    branch.requireFields.forEach((f) => !required.has(f) && required.set(f, { rule, branch }));
  }
  const hidden = new Set([...controlled].filter((f) => !shown.has(f)));
  for (const f of [...required.keys()]) if (hidden.has(f)) required.delete(f);
  return { hidden, required };
}

// ---------------------------------------------------------------------------
// Validation rules
// ---------------------------------------------------------------------------

function target(field: FieldDef, c: RuleCheck, data: RecordData, now: Date): unknown {
  if (c.kind === 'field') return data[c.value];
  if (c.kind === 'today') {
    const d = new Date(now.getTime() + Number(c.value || '0') * 86_400_000);
    return field.type === 'date' ? d.toISOString().slice(0, 10) : d.toISOString();
  }
  return c.value;
}

export function passes(field: FieldDef, c: RuleCheck, data: RecordData, now = new Date()): boolean {
  const value = data[field.name];
  if (c.op === 'not_empty') return !isEmptyValue(value);
  if (isEmptyValue(value)) return true;
  const text = String(value);
  switch (c.op) {
    case 'contains': return text.toLowerCase().includes(c.value.toLowerCase());
    case 'not_contains': return !text.toLowerCase().includes(c.value.toLowerCase());
    case 'pattern':
      try {
        return new RegExp(c.value).test(text);
      } catch {
        return true;
      }
    case 'min_length': return text.length >= Number(c.value);
    case 'max_length': return text.length <= Number(c.value);
  }
  const t = target(field, c, data, now);
  if (isEmptyValue(t)) return true;
  if (c.kind === 'value') return valueMatches(field, c.op as FilterOp, String(t), value, now);
  const cmp = field.type === 'date' && c.kind === 'today' ? compare(field, text.slice(0, 10), t) : compare(field, value, t);
  if (cmp === null) return true;
  switch (c.op) {
    case 'eq': return cmp === 0;
    case 'ne': return cmp !== 0;
    case 'gt': return cmp > 0;
    case 'gte': return cmp >= 0;
    case 'lt': return cmp < 0;
    default: return cmp <= 0;
  }
}

const changedKeys = (before: RecordData, after: RecordData) =>
  new Set([...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(after[k] ?? null)));

/**
 * Field errors of the module's rules for these values: what the server would
 * answer (AUT-14, AUT-17). Validation rules check every save, create or edit,
 * whichever fields changed; required-by-layout-rule fields only when the field
 * or its branch's conditions changed.
 */
export function ruleErrors(module: ModuleDef, before: RecordData | null, after: RecordData, now = new Date()): { path: string; message: string }[] {
  const changed = before ? changedKeys(before, after) : null;
  const out: { path: string; message: string }[] = [];
  for (const rule of module.validationRules ?? []) {
    const field = module.fields.find((f) => f.name === rule.field);
    if (!field) continue;
    if (!conditionsMatch(module, rule.conditions, rule.match, after, now)) continue;
    if (!rule.checks.every((c) => passes(field, c, after, now))) out.push({ path: rule.field, message: rule.message });
  }
  const state = evaluateLayout(module, module.layoutRules ?? [], after, now);
  for (const [name, { branch }] of state.required) {
    if (!isEmptyValue(after[name])) continue;
    if (changed && !changed.has(name) && !branch.conditions.some((c) => changed.has(c.field))) continue;
    if (out.some((o) => o.path === name)) continue;
    const label = module.fields.find((f) => f.name === name)?.label ?? name;
    out.push({ path: name, message: `${label} is required when ${describeConditions(module, branch.conditions, branch.match)}` });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Forms
// ---------------------------------------------------------------------------

/** The record's values as the form holds them now, in the API's shape. */
export function formData(module: ModuleDef, values: Values, record?: CrmRecord | null): RecordData {
  const data: RecordData = record ? { ...record.data } : {};
  for (const f of module.fields) {
    if (!(f.name in values)) continue;
    const v = fromFormValue(f, values[f.name]);
    if (v === null) delete data[f.name];
    else data[f.name] = v;
  }
  return data;
}

const hasRules = (module: ModuleDef) => !!(module.layoutRules?.length || module.validationRules?.length);

/**
 * Wraps a form's resolver with the module's rules: hidden fields lose their
 * errors, and rule errors are added to fields that have none yet. Only fields
 * on the form (`fields`) get them; a rule on a field the form doesn't show is
 * left to the server, whose answer the form shows at the top.
 */
export function withRules(resolver: Resolver<Values>, module: ModuleDef, record: CrmRecord | null | undefined, fields: Set<string>): Resolver<Values> {
  if (!hasRules(module)) return resolver;
  return async (values, context, options) => {
    const result = await resolver(values, context, options);
    const data = formData(module, values, record);
    const { hidden } = evaluateLayout(module, module.layoutRules ?? [], data);
    const errors: FieldErrors<Values> = { ...result.errors };
    for (const name of hidden) delete errors[name];
    for (const e of ruleErrors(module, record ? record.data : null, data)) {
      if (hidden.has(e.path) || errors[e.path] || !fields.has(e.path)) continue;
      errors[e.path] = { type: 'rule', message: e.message };
    }
    return Object.keys(errors).length ? { values: {}, errors } : { values: result.values, errors: {} };
  };
}

/** Fields hidden and required by layout rules for what the form holds now (AUT-13). */
export function useLayoutRules(module: ModuleDef, control: Control<Values>, record?: CrmRecord | null) {
  const values = useWatch({ control }) as Values;
  return useMemo(() => {
    if (!module.layoutRules?.length) return { hidden: new Set<string>(), required: new Set<string>() };
    const state = evaluateLayout(module, module.layoutRules, formData(module, values ?? {}, record));
    return { hidden: state.hidden, required: new Set(state.required.keys()) };
  }, [module, values, record]);
}

/** A field as the form shows it: required when a layout rule asks for it. */
export const withRequired = (field: FieldDef, required: Set<string>): FieldDef => (required.has(field.name) && !field.required ? { ...field, required: true } : field);
