/** Phase 6: automation pages (workflows, saved actions and email templates). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { ModuleDef, SavedAction, Workflow } from '../api/types';
import { NotifierProvider } from '../components/Notifier';
import { AutomationPage } from '../pages/automation/AutomationPage';
import { WorkflowEditorPage } from '../pages/automation/WorkflowEditorPage';
import { compatible, describeAction, describeTrigger, summarizeSaved } from '../pages/automation/helpers';
import modules from './fixtures/modules.json';

const all = modules.data as unknown as ModuleDef[];
const leads = all[0]!;
const opportunities = all.find((m) => m.name === 'opportunities')!;
const field = (m: ModuleDef, name: string) => m.fields.find((f) => f.name === name)!;
const requests: { method: string; url: string; body?: unknown }[] = [];

const WORKFLOW: Workflow = {
  id: 'w1',
  module: 'leads',
  moduleName: 'Leads',
  name: 'Hot web leads',
  description: null,
  isActive: true,
  activatedAt: '2026-12-01T00:00:00Z',
  trigger: { type: 'record', events: ['create', 'update'], fields: ['status'] },
  criteria: [],
  actions: [{ type: 'field_update', actionId: 'a1' }],
  lastRun: { status: 'failed', createdAt: '2026-12-01T10:00:00Z' },
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};
const TEMPLATES = [
  { id: 't1', module: 'leads', moduleName: 'Leads', name: 'Welcome', subject: 'Hi {{firstName}}', body: 'b', usedBy: [{ id: 'a3', name: 'Welcome the lead' }], createdAt: '', updatedAt: '' },
  { id: 't2', module: 'leads', moduleName: 'Leads', name: 'Unused', subject: 'Hello', body: 'b', usedBy: [], createdAt: '', updatedAt: '' },
];
const saved = vi.hoisted(() => ({ list: [] as unknown[] }));
const SAVED: SavedAction[] = [
  { id: 'a1', module: 'leads', moduleName: 'Leads', type: 'field_update', name: 'Make it hot', description: null, config: { updates: [{ field: 'priority', mode: 'value', value: 'High' }] }, usedBy: [{ id: 'w1', name: 'Hot web leads' }], createdAt: '', updatedAt: '' },
  { id: 'a2', module: 'leads', moduleName: 'Leads', type: 'field_update', name: 'Cool down', description: 'Unused', config: { updates: [{ field: 'priority', mode: 'value', value: 'Low' }, { field: 'status', mode: 'value', value: 'Contacted' }] }, usedBy: [], createdAt: '', updatedAt: '' },
  { id: 'a3', module: 'leads', moduleName: 'Leads', type: 'email', name: 'Welcome the lead', description: null, config: { templateId: 't1', recipientFields: ['email'], toOwner: true }, usedBy: [], createdAt: '', updatedAt: '' },
];

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  const respond = (url: string) => {
    if (url === '/modules') return modules;
    if (url === '/automation/workflows') return { data: [WORKFLOW] };
    if (url === '/automation/email-templates') return { data: TEMPLATES };
    if (url === '/automation/actions') return { data: saved.list };
    if (/^\/automation\/workflows\/[^/]+$/.test(url)) return WORKFLOW;
    return { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } };
  };
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        requests.push({ method: 'get', url });
        return { data: respond(url) };
      },
      post: async (url: string, body: Record<string, unknown>) => {
        requests.push({ method: 'post', url, body });
        if (url === '/automation/actions') {
          const created = { ...body, id: 'a9', moduleName: 'Leads', description: null, usedBy: [], createdAt: '', updatedAt: '' };
          saved.list.push(created);
          return { data: created };
        }
        if (url === '/automation/email-templates/preview') return { data: { record: { id: 'r1', title: 'Ada' }, subject: 'Hi Ada', text: 'x', html: '<p>x</p>' } };
        return { data: { ...WORKFLOW, ...body, id: 'w2' } };
      },
      patch: async (url: string, body: unknown) => {
        requests.push({ method: 'patch', url, body });
        return { data: { ...WORKFLOW, ...(body as object) } };
      },
      delete: async () => ({ data: { deleted: true } }),
    },
  };
});

const auth = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth.value }));
auth.value = { user: { id: 'u1', firstName: 'Amina', lastName: 'Admin' }, can: () => true };

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/settings/automation" element={<AutomationPage />} />
            <Route path="/settings/automation/workflows/:id" element={<WorkflowEditorPage />} />
          </Routes>
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  requests.length = 0;
  saved.list = structuredClone(SAVED);
});

describe('automation helpers', () => {
  it('describes triggers and actions in words', () => {
    expect(describeTrigger(WORKFLOW.trigger, leads)).toBe('When a lead is created or updated (Lead Status changes)');
    expect(describeTrigger({ type: 'date', field: 'closeDate', amount: 1, unit: 'days', direction: 'before', time: '09:00' }, opportunities)).toBe('1 day before Expected Close Date, at 09:00');
    expect(describeTrigger({ type: 'date', field: 'closeDate', amount: 0, unit: 'days', direction: 'after' }, opportunities)).toBe('On Expected Close Date, at 09:00');
    expect(describeAction({ type: 'email', actionId: 'a3' }, all, SAVED)).toBe('Send an email: Welcome the lead');
    expect(describeAction({ type: 'create_record', module: 'tasks', mappings: [], owner: { mode: 'record_owner' } }, all, SAVED)).toBe('Create a task');
    expect(summarizeSaved(SAVED[1]!, leads, [])).toBe('Sets Priority Level, Lead Status');
    expect(summarizeSaved(SAVED[2]!, leads, TEMPLATES)).toBe('Sends “Welcome” to Email, owner');
  });

  it('only allows copying between compatible field types', () => {
    expect(compatible(field(leads, 'notes'), field(leads, 'status'))).toBe(true); // picklist into long text
    expect(compatible(field(leads, 'annualRevenue'), field(leads, 'company'))).toBe(false); // text into currency
    expect(compatible(field(leads, 'status'), field(leads, 'priority'))).toBe(true); // picklist into picklist
  });
});

describe('automation pages', () => {
  it('lists workflows with their trigger, actions and last run, and switches them off', async () => {
    const user = userEvent.setup();
    renderAt('/settings/automation');
    const table = await screen.findByRole('table', { name: 'Workflows' });
    expect(await within(table).findByRole('link', { name: 'Hot web leads' })).toBeInTheDocument();
    expect(within(table).getByText('When a lead is created or updated (Lead Status changes)')).toBeInTheDocument();
    expect(await within(table).findByText('Update fields: Make it hot')).toBeInTheDocument();
    expect(within(table).getByText('Failed')).toBeInTheDocument();
    await user.click(within(table).getByRole('switch', { name: 'Active: Hot web leads' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'patch')).toMatchObject({ url: '/automation/workflows/w1', body: { isActive: false } }));
  });

  it('shows which email notifications use a template and blocks deleting it', async () => {
    renderAt('/settings/automation?tab=templates');
    const table = await screen.findByRole('table', { name: 'Email templates' });
    expect(await within(table).findByText('Welcome the lead')).toBeInTheDocument();
    expect(within(table).getByRole('button', { name: 'Delete Welcome' })).toBeDisabled();
    expect(within(table).getByRole('button', { name: 'Delete Unused' })).toBeEnabled();
  });

  it('lists saved field updates with what they do and where they are used', async () => {
    const user = userEvent.setup();
    renderAt('/settings/automation?tab=field-updates');
    const table = await screen.findByRole('table', { name: 'Field updates' });
    expect(await within(table).findByRole('button', { name: 'Make it hot' })).toBeInTheDocument();
    expect(within(table).queryByText('Welcome the lead')).not.toBeInTheDocument();
    expect(within(table).getByText('Sets Priority Level')).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Hot web leads' })).toBeInTheDocument();
    expect(within(table).getByRole('button', { name: 'Delete Make it hot' })).toBeDisabled();
    expect(within(table).getByRole('button', { name: 'Delete Cool down' })).toBeEnabled();

    await user.click(within(table).getByRole('button', { name: 'Make it hot' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Used by the workflow “Hot web leads”/)).toBeInTheDocument();
    await user.clear(within(dialog).getByRole('textbox', { name: 'Name' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Make it very hot');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'patch')).toMatchObject({ url: '/automation/actions/a1', body: { name: 'Make it very hot', config: { updates: [{ field: 'priority', mode: 'value', value: 'High' }] } } }));
  });

  it('builds a workflow and saves its definition', async () => {
    const user = userEvent.setup();
    renderAt('/settings/automation/workflows/new');
    await user.type(await screen.findByRole('textbox', { name: 'Workflow name' }), 'Qualified follow-up');
    await user.click(screen.getByRole('combobox', { name: 'Module' }));
    await user.click(await screen.findByRole('option', { name: 'Leads' }));

    await user.click(screen.getByRole('checkbox', { name: 'Updated' }));
    await user.click(screen.getByRole('checkbox', { name: 'Created' }));
    expect(screen.getByText(/When a lead is updated\./)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add action' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Update fields' }));
    const action = screen.getByRole('region', { name: 'Action 1: Update fields' });
    // Pick an existing field update first, then create a new one from the workflow.
    await user.click(within(action).getByRole('combobox', { name: 'Field update' }));
    await user.click(await screen.findByRole('option', { name: 'Cool down' }));
    expect(within(action).getByText('Sets Priority Level, Lead Status')).toBeInTheDocument();
    await user.click(within(action).getByRole('combobox', { name: 'Field update' }));
    await user.click(await screen.findByRole('option', { name: /New field update/ }));
    const dialog = await screen.findByRole('dialog', { name: 'New field update' });
    expect(within(dialog).getByRole('combobox', { name: 'Module' })).toHaveAttribute('aria-disabled', 'true');
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Prioritize');
    await user.click(within(dialog).getByRole('combobox', { name: 'Field' }));
    await user.click(await screen.findByRole('option', { name: 'Priority Level' }));
    await user.click(within(dialog).getByRole('combobox', { name: 'Value' }));
    await user.click(await screen.findByRole('option', { name: 'High' }));
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(requests.find((r) => r.method === 'post' && r.url === '/automation/actions')!.body).toEqual({
      module: 'leads', type: 'field_update', name: 'Prioritize', description: null, config: { updates: [{ field: 'priority', mode: 'value', value: 'High' }] },
    });
    expect(await within(action).findByText('Sets Priority Level')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create workflow' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'post' && r.url === '/automation/workflows')).toBeTruthy());
    expect(requests.find((r) => r.url === '/automation/workflows' && r.method === 'post')!.body).toEqual({
      module: 'leads',
      name: 'Qualified follow-up',
      description: null,
      isActive: false,
      trigger: { type: 'record', events: ['update'] },
      criteria: [],
      actions: [{ type: 'field_update', actionId: 'a9' }],
    });
  });

  it('refuses to save a workflow without actions', async () => {
    const user = userEvent.setup();
    renderAt('/settings/automation/workflows/new');
    await user.type(await screen.findByRole('textbox', { name: 'Workflow name' }), 'Empty');
    await user.click(screen.getByRole('combobox', { name: 'Module' }));
    await user.click(await screen.findByRole('option', { name: 'Leads' }));
    await user.click(screen.getByRole('button', { name: 'Create workflow' }));
    expect(await screen.findByText('Add at least one action')).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'post')).toBe(false);
  });
});
