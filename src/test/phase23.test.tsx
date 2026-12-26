/** Phase 23: layout rules and validation rules (AUT-11 to AUT-20) in the web app. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { LayoutRule, LayoutRuleDef, ModuleDef, MyWizard, ValidationRule, ValidationRuleDef } from '../api/types';
import { NotifierProvider } from '../components/Notifier';
import { RecordFormDialog } from '../crm/RecordFormDialog';
import { RecordWizardDialog } from '../crm/RecordWizardDialog';
import { evaluateLayout, passes, ruleErrors } from '../crm/rules';
import { LayoutRulesPage } from '../pages/rules/LayoutRulesPage';
import { ValidationRulesPage } from '../pages/rules/ValidationRulesPage';
import modules from './fixtures/modules.json';

const baseLeads = (modules as { data: ModuleDef[] }).data.find((m) => m.name === 'leads')!;
const REASON: LayoutRuleDef = {
  id: 'lr1', name: 'Why unqualified', field: 'status',
  branches: [{ match: 'all', conditions: [{ field: 'status', op: 'eq', value: 'Unqualified' }], showFields: ['notes'], showSections: [], requireFields: ['notes'] }],
};
const REVENUE: ValidationRuleDef = {
  id: 'vr1', name: 'Revenue cap', field: 'annualRevenue', message: 'Revenue must be at most 1000', match: 'all', conditions: [], checks: [{ op: 'lte', kind: 'value', value: '1000' }],
};
const leads: ModuleDef = { ...baseLeads, layoutRules: [REASON], validationRules: [REVENUE] };

const LAYOUT_RULE: LayoutRule = {
  ...REASON, description: null, module: { name: 'leads', displayName: 'Leads', singularName: 'Lead' }, layout: { id: 'standard', name: 'Standard layout' },
  fieldLabel: 'Lead Status', summary: 'When Lead Status is Unqualified: show Notes; require Notes', isActive: true, createdAt: '', updatedAt: '',
};
const VALIDATION_RULE: ValidationRule = {
  ...REVENUE, description: null, module: { name: 'leads', displayName: 'Leads', singularName: 'Lead' }, fieldLabel: 'Annual Revenue',
  summary: 'Annual Revenue must be at most 1000', isActive: true, createdAt: '', updatedAt: '',
};

const requests: { method: string; url: string; body?: unknown }[] = [];
vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        requests.push({ method: 'get', url });
        if (url === '/modules') return { data: modules };
        if (url === '/automation/layout-rules') return { data: { data: [LAYOUT_RULE] } };
        if (url === '/modules/leads/layouts') return { data: { data: [{ id: 'standard', name: 'Standard layout', description: null, roleIds: [], isStandard: true, createdAt: '', updatedAt: '', sections: baseLeads.sections }] } };
        if (url === '/automation/validation-rules') return { data: { data: [VALIDATION_RULE] } };
        return { data: { data: [] } };
      },
      post: async (url: string, body: unknown) => {
        requests.push({ method: 'post', url, body });
        if (url === '/leads') return { data: { id: 'l1', module: 'leads', title: 'X', data: body, refs: {} } };
        if (url.endsWith('/duplicate')) return { data: { ...LAYOUT_RULE, id: 'lr2', name: 'Copy of Why unqualified', isActive: false } };
        return { data: {} };
      },
      patch: async (url: string, body: unknown) => { requests.push({ method: 'patch', url, body }); return { data: { ...LAYOUT_RULE, ...(body as object) } }; },
      delete: async (url: string) => { requests.push({ method: 'delete', url }); return { data: {} }; },
    },
  };
});
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', firstName: 'Amina', lastName: 'Admin', email: 'a@x', timezone: 'Europe/Paris' }, can: () => true }) }));

function wrap(ui: React.ReactNode, path = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/settings/layout-rules" element={<LayoutRulesPage />} />
            <Route path="/settings/validation-rules" element={<ValidationRulesPage />} />
            <Route path="*" element={ui} />
          </Routes>
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  requests.length = 0;
});

describe('rule evaluation (mirrors the API)', () => {
  it('hides controlled fields until a branch shows them, and requires them only then', () => {
    expect(evaluateLayout(leads, [REASON], { status: 'New' }).hidden.has('notes')).toBe(true);
    const on = evaluateLayout(leads, [REASON], { status: 'Unqualified' });
    expect(on.hidden.has('notes')).toBe(false);
    expect([...on.required.keys()]).toEqual(['notes']);
  });

  it('gives the server’s messages, on create and on every edit', () => {
    expect(ruleErrors(leads, null, { lastName: 'X', status: 'Unqualified', annualRevenue: 5000 })).toEqual([
      { path: 'annualRevenue', message: 'Revenue must be at most 1000' },
      { path: 'notes', message: 'Notes is required when Lead Status is Unqualified' },
    ]);
    // An edit that doesn't touch the field is still checked by validation rules (not by layout rules).
    const before = { lastName: 'X', status: 'Unqualified', annualRevenue: 5000 };
    expect(ruleErrors(leads, before, { ...before, lastName: 'Y' })).toEqual([{ path: 'annualRevenue', message: 'Revenue must be at most 1000' }]);
    expect(ruleErrors(leads, before, { ...before, lastName: 'Y', annualRevenue: 900 })).toEqual([]);
  });

  it('lets empty values pass every check except not empty, and compares with today', () => {
    const revenue = leads.fields.find((f) => f.name === 'annualRevenue')!;
    expect(passes(revenue, { op: 'lte', kind: 'value', value: '10' }, {})).toBe(true);
    expect(passes(revenue, { op: 'not_empty', kind: 'value', value: '' }, {})).toBe(false);
    const date = { ...revenue, name: 'closeDate', type: 'date' as const };
    const now = new Date('2026-12-25T10:00:00Z');
    expect(passes(date, { op: 'gte', kind: 'today', value: '0' }, { closeDate: '2026-12-24' }, now)).toBe(false);
    expect(passes(date, { op: 'gte', kind: 'today', value: '-1' }, { closeDate: '2026-12-24' }, now)).toBe(true);
  });
});

describe('rules in record forms (AUT-13, AUT-17)', () => {
  it('shows a controlled field when its branch matches and checks the rules before saving', async () => {
    const user = userEvent.setup();
    const { unmount } = wrap(<RecordFormDialog module={leads} open onClose={() => {}} />);
    const dlg = await screen.findByRole('dialog', { name: 'New lead' });
    expect(within(dlg).queryByLabelText(/^Notes/)).not.toBeInTheDocument();
    unmount();

    wrap(<RecordFormDialog module={leads} open preset={{ status: 'Unqualified', annualRevenue: 5000 }} onClose={() => {}} />);
    const form = await screen.findByRole('dialog', { name: 'New lead' });
    expect(within(form).getByLabelText(/^Notes/)).toBeRequired();
    await user.type(within(form).getByLabelText(/Last Name/), 'Rule');
    await user.click(within(form).getByRole('button', { name: 'Create lead' }));
    expect(await within(form).findByText('Notes is required when Lead Status is Unqualified')).toBeInTheDocument();
    expect(within(form).getByText('Revenue must be at most 1000')).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'post')).toBe(false);

    await user.type(within(form).getByLabelText(/^Notes/), 'Too small');
    await user.clear(within(form).getByLabelText(/Annual Revenue/));
    await user.click(within(form).getByRole('button', { name: 'Create lead' }));
    await waitFor(() => expect(requests.some((r) => r.method === 'post' && r.url === '/leads')).toBe(true));
  });

  it('skips wizard screens whose fields are all hidden', async () => {
    const wizard: MyWizard = {
      id: 'w1', name: 'Lead intake', description: null, layout: { id: 'standard', name: 'Standard layout' }, allowDrafts: false,
      screens: [
        { id: 's1', name: 'Person', description: null, sections: [{ name: 'Who', fields: ['lastName', 'status'] }], labels: {}, buttons: [] },
        { id: 's2', name: 'Why', description: null, sections: [{ name: 'Reason', fields: ['notes'] }], labels: {}, buttons: [] },
      ],
    };
    wrap(<RecordWizardDialog module={leads} wizard={wizard} open onClose={() => {}} />);
    const dlg = await screen.findByRole('dialog', { name: 'New lead' });
    expect(within(dlg).getByText('Not needed')).toBeInTheDocument();
    expect(within(dlg).queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
    expect(within(dlg).getByRole('button', { name: 'Create lead' })).toBeInTheDocument();
  });
});

describe('rule pages under Settings → Customization (AUT-11, AUT-15)', () => {
  it('lists layout rules with their summary, switches, duplicates and deletes them', async () => {
    const user = userEvent.setup();
    wrap(null, '/settings/layout-rules');
    const table = await screen.findByRole('table', { name: 'Layout rules' });
    expect(within(table).getByText('When Lead Status is Unqualified: show Notes; require Notes')).toBeInTheDocument();
    await user.click(within(table).getByRole('switch', { name: 'Why unqualified active' }));
    await waitFor(() => expect(requests).toContainEqual({ method: 'patch', url: '/automation/layout-rules/lr1', body: { isActive: false } }));
    await user.click(within(table).getByRole('button', { name: 'More actions for Why unqualified' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Duplicate' }));
    await waitFor(() => expect(requests.some((r) => r.method === 'post' && r.url === '/automation/layout-rules/lr1/duplicate')).toBe(true));
    await user.click(within(table).getByRole('button', { name: 'More actions for Why unqualified' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Delete rule' }));
    await waitFor(() => expect(requests).toContainEqual({ method: 'delete', url: '/automation/layout-rules/lr1' }));
  });

  it('opens a layout rule in its editor, with its branch', async () => {
    const user = userEvent.setup();
    wrap(null, '/settings/layout-rules');
    await user.click(await screen.findByText('Why unqualified'));
    const dlg = await screen.findByRole('dialog', { name: 'Edit Why unqualified' });
    expect(within(dlg).getByLabelText(/^Name/)).toHaveValue('Why unqualified');
    expect(await within(dlg).findByRole('group', { name: 'Branch 1' })).toBeInTheDocument();
    await user.click(within(dlg).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(requests.some((r) => r.method === 'patch' && r.url === '/automation/layout-rules/lr1')).toBe(true));
    expect(requests.find((r) => r.method === 'patch')!.body).toMatchObject({ field: 'status', branches: REASON.branches });
  });

  it('lists validation rules with their message and saves an edited one', async () => {
    const user = userEvent.setup();
    wrap(null, '/settings/validation-rules');
    const table = await screen.findByRole('table', { name: 'Validation rules' });
    expect(within(table).getByText('“Revenue must be at most 1000”')).toBeInTheDocument();
    await user.click(within(table).getByText('Revenue cap'));
    const dlg = await screen.findByRole('dialog', { name: 'Edit Revenue cap' });
    const message = within(dlg).getByLabelText(/Error message/);
    await user.clear(message);
    await user.type(message, 'Too much');
    await user.click(within(dlg).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(requests.some((r) => r.method === 'patch' && r.url === '/automation/validation-rules/vr1')).toBe(true));
    expect(requests.find((r) => r.method === 'patch')!.body).toMatchObject({ message: 'Too much', checks: REVENUE.checks });
  });
});
