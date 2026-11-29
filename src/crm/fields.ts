/**
 * Field helpers shared by list, detail and form views. Everything here is
 * driven by field metadata, so custom modules (Phase 3) work unchanged.
 */
import * as yup from 'yup';
import type { CrmRecord, FieldDef, ModuleDef, RecordData, RecordRef } from '../api/types';

export const NUMERIC = new Set(['integer', 'decimal', 'currency']);
/** Types the API can sort on. */
export const isSortable = (f: FieldDef) => !['reference', 'user', 'multipicklist', 'textarea'].includes(f.type);

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO timestamp -> value for <input type="datetime-local"> (local time). */
export function isoToLocalInput(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const formatDate = (iso: string) => dateFormat.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTimeFormat.format(new Date(iso));

/** Plain-text rendering of a field value (references are rendered separately as links). */
export function formatValue(field: FieldDef, value: unknown, data?: RecordData, ref?: RecordRef | null): string {
  if (value === null || value === undefined || value === '') return '';
  switch (field.type) {
    case 'boolean':
      return value ? 'Yes' : 'No';
    case 'multipicklist':
      return (value as string[]).join(', ');
    case 'date': {
      const [y, m, d] = String(value).split('-').map(Number);
      return dateFormat.format(new Date(y!, m! - 1, d));
    }
    case 'datetime':
      return formatDateTime(String(value));
    case 'currency': {
      const currency = typeof data?.currency === 'string' ? data.currency : 'USD';
      try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: field.options.precision ?? 2 }).format(Number(value));
      } catch {
        return String(value);
      }
    }
    case 'integer':
    case 'decimal':
      return new Intl.NumberFormat(undefined, { maximumFractionDigits: field.options.precision ?? 2 }).format(Number(value));
    case 'reference':
    case 'user':
      return ref ? (ref.title ?? 'Restricted record') : '';
    default:
      return String(value);
  }
}

/** Value in form state for each type: strings for inputs, booleans, arrays, or reference objects. */
export type FormValue = string | boolean | string[] | RecordRef | null;

export function toFormValue(field: FieldDef, value: unknown, ref?: RecordRef | null): FormValue {
  switch (field.type) {
    case 'boolean':
      return value === true;
    case 'multipicklist':
      return Array.isArray(value) ? (value as string[]) : [];
    case 'reference':
    case 'user':
      return typeof value === 'string' ? (ref ?? { id: value, module: field.options.targetModules?.[0] ?? 'users', title: null }) : null;
    case 'datetime':
      return typeof value === 'string' ? isoToLocalInput(value) : '';
    default:
      return value === null || value === undefined ? '' : String(value);
  }
}

/** Form value -> API value (null clears the field). */
export function fromFormValue(field: FieldDef, value: FormValue | undefined): unknown {
  if (value === undefined) return null;
  switch (field.type) {
    case 'boolean':
      return !!value;
    case 'multipicklist':
      return Array.isArray(value) && value.length ? value : null;
    case 'reference':
    case 'user':
      return value && typeof value === 'object' && !Array.isArray(value) ? value.id : null;
    case 'datetime':
      return typeof value === 'string' && value ? new Date(value).toISOString() : null;
    case 'integer':
    case 'decimal':
    case 'currency':
      return typeof value === 'string' && value.trim() !== '' ? Number(value) : null;
    default:
      return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
  }
}

/** Initial form values: the record's data, or field defaults for a new record. */
export function initialValues(module: ModuleDef, record?: CrmRecord | null, preset: RecordData = {}, presetRefs: Record<string, RecordRef> = {}) {
  const values: Record<string, FormValue> = {};
  for (const f of module.fields) {
    const raw = record ? record.data[f.name] : f.name in preset ? preset[f.name] : f.defaultValue;
    values[f.name] = toFormValue(f, raw, record?.refs[f.name] ?? presetRefs[f.name]);
  }
  return values;
}

/** Client-side validation mirroring the server rules (the server stays authoritative). */
export function buildSchema(fields: FieldDef[]) {
  const shape: Record<string, yup.AnySchema> = {};
  for (const f of fields) {
    if (f.readOnly) continue;
    const o = f.options;
    let s: yup.AnySchema;
    if (NUMERIC.has(f.type)) {
      let n = yup
        .string()
        .test('number', 'Must be a number', (v) => !v || !Number.isNaN(Number(v)))
        .test('integer', 'Must be a whole number', (v) => f.type !== 'integer' || !v || Number.isInteger(Number(v)));
      if (o.min !== undefined) n = n.test('min', `Must be at least ${o.min}`, (v) => !v || Number(v) >= o.min!);
      if (o.max !== undefined) n = n.test('max', `Must be at most ${o.max}`, (v) => !v || Number(v) <= o.max!);
      s = n;
    } else if (f.type === 'boolean') {
      s = yup.boolean();
    } else if (f.type === 'multipicklist') {
      s = yup.array(yup.string());
    } else if (f.type === 'reference' || f.type === 'user') {
      s = yup.mixed().nullable();
    } else {
      let t = yup.string().trim();
      if (f.type === 'email') t = t.email('Must be a valid email address');
      if (o.maxLength) t = t.max(o.maxLength, `Must be at most ${o.maxLength} characters`);
      if (o.minLength) t = t.test('minLength', `Must be at least ${o.minLength} characters`, (v) => !v || v.length >= o.minLength!);
      if (f.type === 'date' || f.type === 'datetime') {
        // Compare the day part ("YYYY-MM-DD", also the start of datetime-local values).
        if (o.minDate) t = t.test('minDate', `Must be on or after ${o.minDate}`, (v) => !v || v.slice(0, 10) >= o.minDate!);
        if (o.maxDate) t = t.test('maxDate', `Must be on or before ${o.maxDate}`, (v) => !v || v.slice(0, 10) <= o.maxDate!);
      }
      if (o.pattern) t = t.matches(new RegExp(o.pattern), { message: o.patternMessage ?? 'Has an invalid format', excludeEmptyString: true });
      s = t;
    }
    if (f.required) {
      s = s.test('required', `${f.label} is required`, (v: unknown) => !(v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)));
    }
    shape[f.name] = s;
  }
  return yup.object(shape);
}

/** Fields shown as list columns (title fields are merged into the "Name" column). */
export const listColumns = (module: ModuleDef) => module.fields.filter((f) => f.showInList && !module.titleFields.includes(f.name)).slice(0, 6);
