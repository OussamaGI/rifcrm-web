import { fromOptionsForm, layoutPayload, layoutProblems, moveField, toFieldName, toModuleName, toOptionsForm, type LayoutSection } from '../pages/admin/modules/builder';

describe('name suggestions', () => {
  it('derives module API names (snake_case)', () => {
    expect(toModuleName('Projects')).toBe('projects');
    expect(toModuleName('Service Tickets (EU)')).toBe('service_tickets_eu');
    expect(toModuleName('2024 Événements')).toBe('evenements');
  });

  it('derives field API names (camelCase)', () => {
    expect(toFieldName('Project Budget')).toBe('projectBudget');
    expect(toFieldName('VAT number (EU)')).toBe('vatNumberEu');
    expect(toFieldName('1st contact')).toBe('stContact');
    expect(toFieldName('Échéance')).toBe('echeance');
  });
});

describe('field options', () => {
  const form = { ...toOptionsForm(), min: '0', max: '100', precision: '2', minLength: '2', pattern: '^A', patternMessage: 'Starts with A', values: 'Low\nHigh\n\nLow', minDate: '2026-01-01', targetModules: ['accounts'], onDelete: 'restrict' as const };

  it('keeps only the options a type accepts', () => {
    expect(fromOptionsForm('integer', form)).toEqual({ min: 0, max: 100 });
    expect(fromOptionsForm('currency', form)).toEqual({ min: 0, max: 100, precision: 2 });
    expect(fromOptionsForm('text', form)).toEqual({ minLength: 2, pattern: '^A', patternMessage: 'Starts with A' });
    expect(fromOptionsForm('email', form)).toEqual({ minLength: 2 });
    expect(fromOptionsForm('picklist', form)).toEqual({ values: ['Low', 'High'] });
    expect(fromOptionsForm('date', form)).toEqual({ minDate: '2026-01-01' });
    expect(fromOptionsForm('reference', form)).toEqual({ targetModules: ['accounts'], onDelete: 'restrict' });
    expect(fromOptionsForm('boolean', form)).toEqual({});
  });

  it('round-trips stored options', () => {
    const stored = { values: ['A', 'B'], min: 1 };
    expect(fromOptionsForm('picklist', toOptionsForm(stored))).toEqual({ values: ['A', 'B'] });
    expect(fromOptionsForm('decimal', toOptionsForm(stored))).toEqual({ min: 1 });
  });
});

describe('layout editing', () => {
  const sections: LayoutSection[] = [
    { id: 'a', name: 'Main', fields: ['name', 'code'] },
    { id: 'b', name: 'Extra', fields: ['notes'] },
  ];

  it('moves fields within and across sections', () => {
    expect(moveField(sections, 'code', 'a', 0).map((s) => s.fields)).toEqual([['code', 'name'], ['notes']]);
    expect(moveField(sections, 'code', 'b', 0).map((s) => s.fields)).toEqual([['name'], ['code', 'notes']]);
    expect(moveField(sections, 'name', 'b', 99).map((s) => s.fields)).toEqual([['code'], ['notes', 'name']]);
  });

  it('flags invalid layouts and drops empty sections from the payload', () => {
    expect(layoutProblems(sections)).toEqual([]);
    expect(layoutProblems([...sections, { id: 'c', name: 'main', fields: [] }])).toEqual(['Two sections are named “main”']);
    expect(layoutProblems([{ ...sections[0]!, name: ' ' }])).toEqual(['Every section needs a name']);
    expect(layoutPayload([...sections, { id: 'c', name: 'Empty', fields: [] }])).toEqual({
      sections: [{ name: 'Main', fields: ['name', 'code'] }, { name: 'Extra', fields: ['notes'] }],
    });
  });
});
