/** Pure helpers for the module builder (mirrors the API's rules in builder.service.ts). */
import type { FieldDef, FieldOptions, FieldType, ModuleDef } from '../../../api/types';

export const TYPE_GROUPS: { label: string; types: { type: FieldType; label: string; hint: string }[] }[] = [
  {
    label: 'Text',
    types: [
      { type: 'text', label: 'Single line text', hint: 'Up to 255 characters' },
      { type: 'textarea', label: 'Multi-line text', hint: 'Long notes and descriptions' },
      { type: 'email', label: 'Email', hint: 'Validated email address' },
      { type: 'phone', label: 'Phone', hint: 'Phone number' },
      { type: 'url', label: 'URL', hint: 'Website link' },
    ],
  },
  {
    label: 'Number',
    types: [
      { type: 'integer', label: 'Whole number', hint: 'No decimals' },
      { type: 'decimal', label: 'Decimal', hint: 'With precision control' },
      { type: 'currency', label: 'Currency', hint: 'Money amount' },
    ],
  },
  {
    label: 'Date & time',
    types: [
      { type: 'date', label: 'Date', hint: 'Day only' },
      { type: 'time', label: 'Time', hint: 'Time of day' },
      { type: 'datetime', label: 'Date & time', hint: 'Day and time' },
    ],
  },
  {
    label: 'Choice',
    types: [
      { type: 'picklist', label: 'Picklist', hint: 'Pick one value' },
      { type: 'multipicklist', label: 'Multi-select picklist', hint: 'Pick several values' },
      { type: 'boolean', label: 'Yes / No', hint: 'Checkbox' },
    ],
  },
  {
    label: 'Relationship',
    types: [
      { type: 'reference', label: 'Lookup', hint: 'Link to a record of another module' },
      { type: 'user', label: 'User', hint: 'A member of your organization' },
    ],
  },
];

export const TYPE_LABEL = Object.fromEntries(TYPE_GROUPS.flatMap((g) => g.types.map((t) => [t.type, t.label]))) as Record<FieldType, string>;

export const TEXT_TYPES: ReadonlySet<FieldType> = new Set(['text', 'textarea', 'email', 'phone', 'url']);
export const NUMBER_TYPES: ReadonlySet<FieldType> = new Set(['integer', 'decimal', 'currency']);
export const UNIQUE_TYPES: ReadonlySet<FieldType> = new Set(['text', 'email', 'phone', 'url', 'integer', 'decimal', 'currency', 'date']);
export const NO_DEFAULT_TYPES: ReadonlySet<FieldType> = new Set(['reference', 'user']);
export const TITLE_TYPES: ReadonlySet<FieldType> = new Set(['text', 'email', 'phone', 'url', 'integer', 'picklist', 'date']);

export const MODULE_NAME_RE = /^[a-z][a-z0-9_]{1,49}$/;
export const FIELD_NAME_RE = /^[a-z][a-zA-Z0-9_]{0,49}$/;
export const RESERVED_FIELD_NAMES = new Set([
  'id', 'module', 'title', 'data', 'refs', 'owner', 'ownerId', 'createdAt', 'updatedAt', 'createdBy', 'createdById',
  'updatedBy', 'updatedById', 'page', 'limit', 'sort', 'search', 'scope', 'dryRun', 'view',
]);

/** "Project Budget (USD)" -> "project_budget_usd" (module API names). */
export const toModuleName = (label: string) =>
  label.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 50);

/** "Project Budget (USD)" -> "projectBudgetUsd" (field API names, camelCase like the standard fields). */
export function toFieldName(label: string) {
  const words = label.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  const name = words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0]!.toUpperCase() + w.slice(1).toLowerCase())).join('');
  return name.replace(/^[^a-z]+/, '').slice(0, 50);
}

/** Editable string form of field options (inputs hold strings; blank = unset). */
export interface OptionsForm {
  minLength: string;
  maxLength: string;
  pattern: string;
  patternMessage: string;
  min: string;
  max: string;
  precision: string;
  minDate: string;
  maxDate: string;
  values: string; // one per line
  targetModules: string[];
  onDelete: NonNullable<FieldOptions['onDelete']>;
}

export const toOptionsForm = (o: FieldOptions = {}): OptionsForm => ({
  minLength: o.minLength?.toString() ?? '',
  maxLength: o.maxLength?.toString() ?? '',
  pattern: o.pattern ?? '',
  patternMessage: o.patternMessage ?? '',
  min: o.min?.toString() ?? '',
  max: o.max?.toString() ?? '',
  precision: o.precision?.toString() ?? '',
  minDate: o.minDate ?? '',
  maxDate: o.maxDate ?? '',
  values: (o.values ?? []).join('\n'),
  targetModules: o.targetModules ?? [],
  onDelete: o.onDelete ?? 'set_null',
});

const num = (s: string) => (s.trim() === '' ? undefined : Number(s));
const str = (s: string) => (s.trim() === '' ? undefined : s.trim());

/** Options payload for a field type: only the keys that type accepts (the API rejects others). */
export function fromOptionsForm(type: FieldType, f: OptionsForm): FieldOptions {
  const o: FieldOptions = {};
  if (TEXT_TYPES.has(type)) {
    o.minLength = num(f.minLength);
    o.maxLength = num(f.maxLength);
    if (type === 'text' || type === 'textarea') {
      o.pattern = f.pattern.trim() === '' ? undefined : f.pattern;
      o.patternMessage = o.pattern ? str(f.patternMessage) : undefined;
    }
  } else if (NUMBER_TYPES.has(type)) {
    o.min = num(f.min);
    o.max = num(f.max);
    if (type !== 'integer') o.precision = num(f.precision);
  } else if (type === 'date' || type === 'datetime') {
    o.minDate = str(f.minDate);
    o.maxDate = str(f.maxDate);
  } else if (type === 'picklist' || type === 'multipicklist') {
    o.values = [...new Set(f.values.split('\n').map((v) => v.trim()).filter(Boolean))];
  } else if (type === 'reference') {
    o.targetModules = f.targetModules;
    o.onDelete = f.onDelete;
  }
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as FieldOptions;
}

export interface LayoutSection {
  id: string; // stable key for drag and drop
  name: string;
  fields: string[];
}

let sectionSeq = 0;
export const newSectionId = () => `section-${++sectionSeq}`;

export const toLayout = (module: Pick<ModuleDef, 'sections'>): LayoutSection[] => module.sections.map((s) => ({ id: newSectionId(), name: s.name, fields: [...s.fields] }));

/** Problems that would make the API reject the layout. Empty sections are dropped on save. */
export function layoutProblems(sections: LayoutSection[]): string[] {
  const problems: string[] = [];
  const names = new Set<string>();
  for (const s of sections) {
    const key = s.name.trim().toLowerCase();
    if (!key) problems.push('Every section needs a name');
    else if (names.has(key)) problems.push(`Two sections are named “${s.name.trim()}”`);
    names.add(key);
  }
  if (!sections.some((s) => s.fields.length)) problems.push('Add at least one field to a section');
  return [...new Set(problems)];
}

export const layoutPayload = (sections: LayoutSection[]) => ({
  sections: sections.filter((s) => s.fields.length).map((s) => ({ name: s.name.trim(), fields: s.fields })),
});

/** Moves a field to `index` within `toSection` (handles moves inside one section and across sections). */
export function moveField(sections: LayoutSection[], field: string, toSection: string, index: number): LayoutSection[] {
  const without = sections.map((s) => ({ ...s, fields: s.fields.filter((f) => f !== field) }));
  return without.map((s) => {
    if (s.id !== toSection) return s;
    const fields = [...s.fields];
    fields.splice(Math.max(0, Math.min(index, fields.length)), 0, field);
    return { ...s, fields };
  });
}

/** Short description of a field's rules, for the fields table. */
export function describeRules(field: FieldDef): string {
  const o = field.options;
  const parts: string[] = [];
  if (o.values?.length) parts.push(`${o.values.length} values`);
  if (o.targetModules?.length) parts.push(`→ ${o.targetModules.join(', ')}`);
  if (o.min !== undefined || o.max !== undefined) parts.push(`${o.min ?? '…'} – ${o.max ?? '…'}`);
  if (o.minLength !== undefined || o.maxLength !== undefined) parts.push(`${o.minLength ?? 0}–${o.maxLength ?? '…'} chars`);
  if (o.minDate || o.maxDate) parts.push(`${o.minDate ?? '…'} – ${o.maxDate ?? '…'}`);
  if (o.pattern) parts.push('pattern');
  return parts.join(' · ');
}
