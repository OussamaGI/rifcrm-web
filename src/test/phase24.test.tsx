/** Phase 24: assignment rules (AUT-21 to AUT-28) in the web app. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { AssignmentRule, ModuleDef } from '../api/types';
import { NotifierProvider } from '../components/Notifier';
import { RecordFormDialog } from '../crm/RecordFormDialog';
import { AssignmentRulePage, unreachable } from '../pages/automation/AssignmentRulePage';
import { AutomationPage } from '../pages/automation/AutomationPage';
import modules from './fixtures/modules.json';

const baseLeads = (modules as { data: ModuleDef[] }).data.find((m) => m.name === 'leads')!;
const leads: ModuleDef = { ...baseLeads, assignmentRule: { name: 'Inbound' } };
const MOD = { name: 'leads', displayName: 'Leads', singularName: 'Lead' };

const rule = (extra: Partial<AssignmentRule>): AssignmentRule => ({
  id: 'r1', name: 'Inbound', description: null, module: MOD, isActive: true, assignedLast30Days: 4, createdAt: '', updatedAt: '',
  entries: [{
    id: 'e1', name: null, match: 'all', conditions: [], users: [{ userId: 'u2', name: 'Ben Bell', paused: false, active: true }], roles: [],
    rotation: [{ userId: 'u2', name: 'Ben Bell', unavailable: null, via: null }], next: { userId: 'u2', name: 'Ben Bell' }, summary: 'Every other record → Ben Bell',
  }],
  stats: { byUser: [{ userId: 'u2', name: 'Ben Bell', count: 4 }], byEntry: [{ entryId: 'e1', count: 4 }] },
  ...extra,
});
const RULES = [rule({}), rule({ id: 'r2', name: 'Weekend', isActive: false })];
const USERS = [
  { id: 'u1', firstName: 'Amina', lastName: 'Admin', email: 'a@x', status: 'ACTIVE', isApp: false },
  { id: 'u2', firstName: 'Ben', lastName: 'Bell', email: 'b@x', status: 'ACTIVE', isApp: false },
];

let created: object = {};
const requests: { method: string; url: string; body?: unknown }[] = [];
vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      get: async (url: string, config?: { params?: Record<string, unknown> }) => {
        requests.push({ method: 'get', url });
        if (url === '/modules') return { data: modules };
        if (url === '/automation/assignment-rules') return { data: { data: RULES } };
        if (url === '/automation/assignment-rules/r1') return { data: RULES[0] };
        if (url === '/automation/assignment-rules/r1/history') return { data: { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } } };
        if (url === '/users') return { data: { data: config?.params?.status === 'ACTIVE' ? USERS : [], meta: { page: 1, limit: 100, total: 2, totalPages: 1 } } };
        return { data: { data: [] } };
      },
      post: async (url: string, body: unknown) => {
        requests.push({ method: 'post', url, body });
        if (url === '/leads') return { data: created };
        if (url === '/automation/assignment-rules') return { data: { ...rule({}), id: 'r9', switchedOff: [] } };
        return { data: {} };
      },
      patch: async (url: string, body: unknown) => { requests.push({ method: 'patch', url, body }); return { data: { ...RULES[1], ...(body as object), switchedOff: ['Inbound'] } }; },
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
            <Route path="/settings/automation" element={<AutomationPage />} />
            <Route path="/settings/automation/assignment-rules/:id" element={<AssignmentRulePage />} />
            <Route path="*" element={ui} />
          </Routes>
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  requests.length = 0;
  created = { id: 'l1', module: 'leads', title: 'X', data: {}, refs: {}, owner: { id: 'u2', firstName: 'Ben', lastName: 'Bell', email: 'b@x' }, assignedBy: { rule: 'Inbound', entry: 'Entry 1' } };
});

describe('unreachable entries (AUT-22)', () => {
  it('finds entries an earlier one always takes first', () => {
    const web = { field: 'leadSource', op: 'eq' as const, value: 'Website' };
    const fr = { field: 'country', op: 'eq' as const, value: 'France' };
    expect([...unreachable([{ match: 'all', conditions: [web] }, { match: 'all', conditions: [web, fr] }]).entries()]).toEqual([[1, 0]]);
    expect([...unreachable([{ match: 'all', conditions: [web, fr] }, { match: 'all', conditions: [web] }]).entries()]).toEqual([]);
    expect([...unreachable([{ match: 'any', conditions: [web, fr] }, { match: 'all', conditions: [web] }]).entries()]).toEqual([]);
  });
});

describe('record form (AUT-25)', () => {
  it('leaves the owner to the rules by default and says who got the record', async () => {
    const user = userEvent.setup();
    wrap(<RecordFormDialog module={leads} open onClose={() => {}} />);
    const dlg = await screen.findByRole('dialog', { name: 'New lead' });
    expect(within(dlg).getByRole('switch', { name: /Assigned by the rules/ })).toBeChecked();
    expect(within(dlg).queryByLabelText('Owner')).not.toBeInTheDocument();
    await user.type(within(dlg).getByLabelText(/Last Name/), 'Rule');
    await user.click(within(dlg).getByRole('button', { name: 'Create lead' }));
    await waitFor(() => expect(requests.find((r) => r.url === '/leads')).toBeTruthy());
    expect(requests.find((r) => r.url === '/leads')!.body).not.toHaveProperty('ownerId');
    expect(await screen.findByText('Lead created and assigned to Ben Bell')).toBeInTheDocument();
  });

  it('sends the chosen owner when the rules are turned off, and explains records the creator can’t see', async () => {
    const user = userEvent.setup();
    created = { id: 'l1', module: 'leads', visible: false, owner: { id: 'u2', firstName: 'Ben', lastName: 'Bell' }, assignedBy: { rule: 'Inbound', entry: 'Entry 1' } };
    const { unmount } = wrap(<RecordFormDialog module={leads} open onClose={() => {}} />);
    let dlg = await screen.findByRole('dialog', { name: 'New lead' });
    await user.type(within(dlg).getByLabelText(/Last Name/), 'Rule');
    await user.click(within(dlg).getByRole('button', { name: 'Create lead' }));
    expect(await screen.findByText(/Lead created and assigned to Ben Bell. You can't see their records/)).toBeInTheDocument();
    unmount();

    requests.length = 0;
    wrap(<RecordFormDialog module={leads} open onClose={() => {}} />);
    dlg = await screen.findByRole('dialog', { name: 'New lead' });
    await user.click(within(dlg).getByRole('switch', { name: /Assigned by the rules/ }));
    expect(within(dlg).getByLabelText('Owner')).toBeInTheDocument();
    await user.type(within(dlg).getByLabelText(/Last Name/), 'Mine');
    await user.click(within(dlg).getByRole('button', { name: 'Create lead' }));
    await waitFor(() => expect(requests.find((r) => r.url === '/leads')?.body).toMatchObject({ ownerId: 'u1' }));
  });

  it('keeps the owner picker only, without a rule', async () => {
    wrap(<RecordFormDialog module={{ ...leads, assignmentRule: null }} open onClose={() => {}} />);
    const dlg = await screen.findByRole('dialog', { name: 'New lead' });
    expect(within(dlg).queryByRole('switch', { name: /Assigned by the rules/ })).not.toBeInTheDocument();
    expect(within(dlg).getByLabelText('Owner')).toBeInTheDocument();
  });
});

describe('assignment rules pages (AUT-21 … AUT-24)', () => {
  it('lists rules with their entries and asks before switching another one on', async () => {
    const user = userEvent.setup();
    wrap(null, '/settings/automation?tab=assignment');
    const table = await screen.findByRole('table', { name: 'Assignment rules' });
    expect(within(table).getAllByText('1. Every other record → Ben Bell')).toHaveLength(2);
    await user.click(within(table).getByRole('switch', { name: 'Weekend active' }));
    const confirm = await screen.findByRole('dialog', { name: 'Switch on “Weekend”?' });
    expect(confirm).toHaveTextContent('“Inbound” will be switched off');
    await user.click(within(confirm).getByRole('button', { name: 'Switch on' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'patch')).toMatchObject({ url: '/automation/assignment-rules/r2', body: { isActive: true } }));
    expect(await screen.findByText('Weekend switched on; Inbound switched off')).toBeInTheDocument();
  });

  it('builds a rule with entries and a pool, refusing a catch-all before the last entry', async () => {
    const user = userEvent.setup();
    wrap(null, '/settings/automation/assignment-rules/new?module=leads');
    await user.type(await screen.findByLabelText(/Rule name/), 'Round');
    await user.click(screen.getByRole('button', { name: 'Add entry' }));
    const first = screen.getByRole('region', { name: 'Entry 1' });
    expect(within(first).getByText(/Only the last entry can match every record/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create rule' }));
    expect(await screen.findByText('Entry 1: only the last entry can match every record')).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'post')).toBe(false);

    // Remove the first entry, then give the remaining one a pool.
    await user.click(screen.getByRole('button', { name: 'Remove entry 1' }));
    const entry = screen.getByRole('region', { name: 'Entry 1' });
    await user.click(within(entry).getByLabelText('Add a user to entry 1'));
    await user.click(await screen.findByRole('option', { name: 'Ben Bell' }));
    expect(within(entry).getByRole('switch', { name: 'Ben Bell takes records' })).toBeChecked();
    await user.click(within(entry).getByRole('switch', { name: 'Ben Bell takes records' }));
    await user.click(screen.getByRole('button', { name: 'Create rule' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'post')).toMatchObject({
      url: '/automation/assignment-rules',
      body: { name: 'Round', module: 'leads', isActive: false, entries: [{ match: 'all', conditions: [], users: [{ userId: 'u2', paused: true }], roleIds: [] }] },
    }));
  });

  it('shows who is next per entry, the counts and start over', async () => {
    const user = userEvent.setup();
    wrap(null, '/settings/automation/assignment-rules/r1');
    const entry = await screen.findByRole('region', { name: 'Entry 1' });
    expect(entry).toHaveTextContent('Next: Ben Bell · 4 in 30 days');
    await user.click(within(entry).getByRole('button', { name: 'Start over' }));
    await waitFor(() => expect(requests.some((r) => r.url === '/automation/assignment-rules/r1/entries/e1/start-over')).toBe(true));
    await user.click(screen.getByRole('button', { name: 'History' }));
    expect(await screen.findByRole('table', { name: 'Assignment history' })).toHaveTextContent('No assignments in the last 90 days.');
  });
});
