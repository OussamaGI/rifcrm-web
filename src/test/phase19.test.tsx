/** Phase 19: function triggers (FN-12 to FN-14) in the web app. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { CrmFunctionDetail, FunctionButton, FunctionRun } from '../api/types';
import { NotifierProvider } from '../components/Notifier';
import { FunctionButtons } from '../crm/FunctionButtons';
import { FunctionPage } from '../pages/automation/FunctionPage';
import modules from './fixtures/modules.json';

vi.mock('../components/CodeEditor', () => ({ default: () => <textarea aria-label="Code" readOnly /> }));

const FN: CrmFunctionDetail = {
  id: 'f1', name: 'score_lead', label: 'Score lead', description: null, module: 'leads', moduleLabel: 'Leads', active: true,
  publishedVersion: 2, publishedAt: '2026-12-16T09:00:00Z', hasDraftChanges: false, userId: 'fu1', consecutiveFailures: 0, createdAt: '', updatedAt: '',
  schedule: null, scheduleText: null, nextRunAt: null, button: null, category: 'automation',
  draftCode: 'export default async function () {}', draftDomains: [], publishedDomains: [], secrets: [], usedBy: [],
};
const BUTTONS: FunctionButton[] = [
  { functionId: 'f1', label: 'Score', confirm: 'Score this lead?', inputs: [{ name: 'note', label: 'Note', type: 'text', required: true }] },
  { functionId: 'f2', label: 'Sync now', confirm: null, inputs: [] },
];
const RUN: FunctionRun = {
  id: 'r1', functionId: 'f1', version: 2, trigger: 'button', triggeredById: 'u2', test: false, workflowId: null, workflowRunId: null, recordId: 'l1', module: 'leads', status: 'done',
  startedAt: '2026-12-17T10:00:00Z', finishedAt: '2026-12-17T10:00:01Z', durationMs: 30, crmCalls: 1, httpCalls: 0, log: [], calls: [], input: {}, result: null, error: null, errorLine: null,
};

const state = vi.hoisted(() => ({ fn: null as unknown }));
const requests: { method: string; url: string; body?: unknown }[] = [];
vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        requests.push({ method: 'get', url });
        if (url === '/modules') return { data: modules };
        if (url === '/roles') return { data: { data: [{ id: 'r-rep', name: 'sales_rep', displayName: 'Sales Rep' }, { id: 'r-mgr', name: 'manager', displayName: 'Manager' }] } };
        if (url === '/functions/f1') return { data: state.fn };
        if (url === '/functions/buttons') return { data: { data: BUTTONS } };
        if (url === '/functions/f1/runs') return { data: { data: [RUN], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } } };
        if (url === '/openapi.json') return { data: { servers: [{ url: 'http://localhost:4000/api/v1' }], paths: {}, components: {} } };
        return { data: { data: [] } };
      },
      post: async (url: string, body: unknown) => {
        requests.push({ method: 'post', url, body });
        if (url.endsWith('/press')) return { data: { runId: 'r9', status: 'done', message: '2 leads at Acme', error: null, errorLine: null, updated: ['Priority Level'] } };
        return { data: {} };
      },
      patch: async (url: string, body: unknown) => {
        requests.push({ method: 'patch', url, body });
        state.fn = { ...(state.fn as object), ...(body as object) };
        return { data: state.fn };
      },
    },
  };
});

vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', firstName: 'Amina', lastName: 'Admin', timezone: 'Europe/Paris' }, can: () => true }) }));

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/settings/automation/functions/:id" element={<FunctionPage />} />
            <Route path="/leads/:id" element={<FunctionButtons module="leads" recordId="l1" />} />
          </Routes>
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  requests.length = 0;
  state.fn = structuredClone(FN);
});

describe('Triggers tab', () => {
  it('saves a weekly schedule in the Admin’s time zone', async () => {
    const user = userEvent.setup();
    state.fn = { ...FN, category: 'scheduled', module: null, moduleLabel: null };
    renderAt('/settings/automation/functions/f1?tab=triggers');
    expect(await screen.findByRole('tab', { name: 'Schedule' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('Button on records')).not.toBeInTheDocument();
    await user.click(await screen.findByRole('combobox', { name: 'Runs' }));
    await user.click(await screen.findByRole('option', { name: 'Every week' }));
    expect(screen.getByRole('combobox', { name: 'Time zone' })).toHaveValue('Europe/Paris');
    await user.click(screen.getByRole('checkbox', { name: 'Fri' }));
    await user.click(screen.getByRole('button', { name: 'Save schedule' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'patch')).toMatchObject({ url: '/functions/f1', body: { schedule: { every: 'weekly', time: '07:00', days: [1, 2, 3, 4], timezone: 'Europe/Paris' } } }));
  });

  it('sets up the record button with roles and a form', async () => {
    const user = userEvent.setup();
    renderAt('/settings/automation/functions/f1?tab=triggers');
    expect(await screen.findByRole('tab', { name: 'Workflows & button' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Runs' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('switch', { name: 'No button' }));
    await user.clear(screen.getByRole('textbox', { name: 'Button label' }));
    await user.type(screen.getByRole('textbox', { name: 'Button label' }), 'Score');
    await user.click(screen.getByRole('combobox', { name: 'Roles that see it' }));
    await user.click(await screen.findByRole('option', { name: 'Sales Rep' }));
    await user.keyboard('{Escape}');
    await user.type(screen.getByRole('textbox', { name: 'Confirmation' }), 'Score this lead?');
    await user.click(screen.getByRole('button', { name: 'Add input' }));
    await user.type(screen.getByRole('textbox', { name: 'Input 1 name' }), 'note');
    await user.type(screen.getByRole('textbox', { name: 'Input 1 label' }), 'Note');
    await user.click(screen.getByRole('checkbox', { name: 'Required' }));
    await user.click(screen.getByRole('button', { name: 'Save button' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'patch')?.body).toEqual({
      button: { label: 'Score', roleIds: ['r-rep'], confirm: 'Score this lead?', inputs: [{ name: 'note', label: 'Note', type: 'text', required: true }] },
    }));
  });

  it('shows how to call an API function', async () => {
    state.fn = { ...FN, category: 'api', module: null, moduleLabel: null };
    renderAt('/settings/automation/functions/f1?tab=triggers');
    expect(await screen.findByRole('tab', { name: 'Endpoint' })).toBeInTheDocument();
    expect(await screen.findByText('Callable now: it runs version 2.')).toBeInTheDocument();
    expect(await screen.findByLabelText('Endpoint (curl)')).toHaveTextContent('POST http://localhost:4000/api/v1/functions/score_lead/invoke');
  });

  it('labels runs by what started them', async () => {
    renderAt('/settings/automation/functions/f1?tab=runs');
    const table = await screen.findByRole('table', { name: 'Function runs' });
    expect(await within(table).findByText('Button · v2')).toBeInTheDocument();
  });
});

describe('buttons on records', () => {
  it('asks for confirmation and the form, then shows the function’s message', async () => {
    const user = userEvent.setup();
    renderAt('/leads/l1');
    await user.click(await screen.findByRole('button', { name: 'Score' }));
    const dialog = await screen.findByRole('dialog', { name: 'Score' });
    expect(dialog).toHaveTextContent('Score this lead?');
    const run = within(dialog).getByRole('button', { name: 'Run' });
    expect(run).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox', { name: 'Note' }), 'call back');
    await user.click(run);
    await waitFor(() => expect(requests).toContainEqual({ method: 'post', url: '/functions/f1/press', body: { recordId: 'l1', input: { note: 'call back' } } }));
    expect(await screen.findByText('2 leads at Acme')).toBeInTheDocument();
  });

  it('runs buttons without a form at once', async () => {
    const user = userEvent.setup();
    renderAt('/leads/l1');
    await user.click(await screen.findByRole('button', { name: 'Sync now' }));
    await waitFor(() => expect(requests).toContainEqual({ method: 'post', url: '/functions/f2/press', body: { recordId: 'l1', input: {} } }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
