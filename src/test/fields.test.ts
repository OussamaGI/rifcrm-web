import { describe, expect, it } from 'vitest';
import type { FieldDef, ModuleDef } from '../api/types';
import { buildSchema, formatValue, fromFormValue, initialValues, isoToLocalInput, listColumns, toFormValue } from '../crm/fields';

const f = (name: string, type: FieldDef['type'], extra: Partial<FieldDef> = {}): FieldDef => ({
  id: name, name, label: name, type, isSystem: true, required: false, isUnique: false, readOnly: false, showInList: false,
  section: 'Details', position: 0, helpText: null, defaultValue: null, options: {}, ...extra,
});

describe('form value conversion', () => {
  it('round-trips each type between API and form values', () => {
    expect(fromFormValue(f('n', 'currency'), '1200.5')).toBe(1200.5);
    expect(fromFormValue(f('n', 'integer'), '')).toBeNull();
    expect(fromFormValue(f('t', 'text'), '  hi ')).toBe('hi');
    expect(fromFormValue(f('t', 'text'), '   ')).toBeNull();
    expect(fromFormValue(f('b', 'boolean'), false)).toBe(false);
    expect(fromFormValue(f('m', 'multipicklist'), [])).toBeNull();
    expect(fromFormValue(f('r', 'reference'), { id: 'abc', module: 'accounts', title: 'Acme' })).toBe('abc');
    expect(toFormValue(f('r', 'reference', { options: { targetModules: ['accounts'] } }), 'abc', null)).toEqual({ id: 'abc', module: 'accounts', title: null });

    const iso = '2026-03-04T15:30:00.000Z';
    const local = isoToLocalInput(iso);
    expect(fromFormValue(f('d', 'datetime'), local)).toBe(iso);
  });

  it('uses defaults for new records and data for existing ones', () => {
    const module = { fields: [f('status', 'picklist', { defaultValue: 'New' }), f('name', 'text')] } as unknown as ModuleDef;
    expect(initialValues(module)).toEqual({ status: 'New', name: '' });
    expect(initialValues(module, null, { name: 'Preset' })).toEqual({ status: 'New', name: 'Preset' });
  });
});

describe('client validation', () => {
  it('mirrors required, email, numeric and range rules', async () => {
    const schema = buildSchema([
      f('lastName', 'text', { required: true, label: 'Last Name' }),
      f('email', 'email'),
      f('probability', 'integer', { options: { min: 0, max: 100 } }),
      f('locked', 'text', { readOnly: true, required: true }),
    ]);
    await expect(schema.validate({ lastName: '', email: '', probability: '' })).rejects.toThrow('Last Name is required');
    await expect(schema.validate({ lastName: 'X', email: 'nope', probability: '' })).rejects.toThrow('valid email');
    await expect(schema.validate({ lastName: 'X', email: '', probability: '101' })).rejects.toThrow('at most 100');
    await expect(schema.validate({ lastName: 'X', email: '', probability: '1.5' })).rejects.toThrow('whole number');
    await expect(schema.validate({ lastName: 'X', email: 'a@b.co', probability: '50' })).resolves.toBeTruthy();
  });
});

describe('display', () => {
  it('formats values and picks list columns', () => {
    expect(formatValue(f('b', 'boolean'), true)).toBe('Yes');
    expect(formatValue(f('a', 'currency'), 1000, { currency: 'EUR' })).toMatch(/1,000|1\.000|1 000/);
    expect(formatValue(f('r', 'reference'), 'x', {}, { id: 'x', module: 'accounts', title: null })).toBe('Restricted record');
    const module = { titleFields: ['name'], fields: [f('name', 'text', { showInList: true }), f('stage', 'picklist', { showInList: true }), f('notes', 'textarea')] } as unknown as ModuleDef;
    expect(listColumns(module).map((c) => c.name)).toEqual(['stage']);
  });
});
