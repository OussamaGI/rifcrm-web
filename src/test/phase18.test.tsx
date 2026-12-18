/** Phase 18: functions (FN-1 to FN-11) in the web app. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { CrmFunction, CrmFunctionDetail, FunctionRun, ModuleDef } from '../api/types';
import { NotifierProvider } from '../components/Notifier';
import { AutomationPage } from '../pages/automation/AutomationPage';
import { FunctionPage } from '../pages/automation/FunctionPage';
import { nameFrom } from '../pages/automation/FunctionsTab';
import { WorkflowEditorPage } from '../pages/automation/WorkflowEditorPage';
import modules from './fixtures/modules.json';

// Monaco doesn't run in jsdom: the editor becomes a text area.
vi.mock('../components/CodeEditor', () => ({
  default: ({ value, onChange, ariaLabel, readOnly }: { value: string; onChange: (v: string) => void; ariaLabel?: string; readOnly?: boolean }) => (
    <textarea aria-label={ariaLabel} value={value} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} />
  ),
}));

const leads = (modules.data as unknown as ModuleDef[])[0]!;
const FN: CrmFunctionDetail = {
  id: 'f1', name: 'score_lead', label: 'Score lead', description: 'Scores new leads', module: 'leads', moduleLabel: 'Leads', active: true,
  publishedVersion: 2, publishedAt: '2026-12-16T09:00:00Z', hasDraftChanges: true, userId: 'fu1', consecutiveFailures: 0, createdAt: '', updatedAt: '',
  schedule: null, scheduleText: null, nextRunAt: null, button: null, category: 'automation',
  draftCode: 'export default async function ({ record }) {\n  return { updates: {} };\n}\n', draftDomains: ['api.rates.io'], publishedDomains: ['api.rates.io'],
  secrets: [{ name: 'API_KEY', updatedAt: '2026-12-16T09:00:00Z' }], usedBy: [{ id: 'w1', name: 'Score new leads', isActive: true }],
};
const LIST: CrmFunction[] = [
  { ...FN, lastRun: { id: 'r1', status: 'failed', startedAt: '2026-12-16T10:00:00Z', error: 'TypeError: x' }, failedLast24h: 3 },
  { ...FN, id: 'f2', name: 'draft_only', label: 'Draft only', publishedVersion: null, active: false, lastRun: null, failedLast24h: 0 },
];
const RUN: FunctionRun = {
  id: 'r9', functionId: 'f1', version: null, trigger: 'test', triggeredById: null, test: true, workflowId: null, workflowRunId: null, recordId: null, module: null, status: 'done',
  startedAt: '2026-12-16T10:00:00Z', finishedAt: '2026-12-16T10:00:01Z', durationMs: 42, crmCalls: 2, httpCalls: 0,
  log: [{ level: 'info', message: 'Scored 87', at: '' }], calls: [{ kind: 'crm', op: 'records.list', module: 'leads', durationMs: 5 }, { kind: 'crm', op: 'records.update', module: 'leads', id: 'l1', simulated: true, durationMs: 3 }],
  input: {}, result: { updates: { priority: 'High' } }, error: null, errorLine: null,
};

const requests: { method: string; url: string; body?: unknown }[] = [];
vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  const page = (data: unknown[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: 1 } });
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        requests.push({ method: 'get', url });
        if (url === '/modules') return { data: modules };
        if (url === '/functions') return { data: { data: LIST } };
        if (url === '/functions/types') return { data: 'interface ModuleData {}' };
        if (url === '/functions/f1') return { data: FN };
        if (url === '/functions/f3') return { data: { ...FN, id: 'f3', label: 'Enrich company' } };
        if (url === '/functions/f4') return { data: { ...FN, id: 'f4', label: 'No module', category: 'api', module: null, moduleLabel: null } };
        if (url === '/functions/f1/runs') return { data: page([{ ...RUN, test: false, version: 2, trigger: 'workflow', status: 'failed', error: 'TypeError: x is null', errorLine: 3 }]) };
        if (url === '/functions/f1/runs/r9') return { data: RUN };
        if (url === '/functions/f1/versions') return { data: { data: [{ version: 2, code: 'v2 code', domains: [], note: 'Better', createdAt: '2026-12-16T09:00:00Z', publishedBy: { id: 'u1', firstName: 'Amina', lastName: 'Admin' } }, { version: 1, code: 'v1 code', domains: [], note: null, createdAt: '2026-12-15T09:00:00Z', publishedBy: null }] } };
        if (url === '/automation/workflows') return { data: { data: [] } };
        if (url === '/automation/workflows/w9') return { data: { id: 'w9', name: 'Score new leads', description: null, module: 'leads', isActive: false, trigger: { type: 'record', events: ['create'] }, criteria: [], actions: [] } };
        if (url === '/automation/actions') return { data: { data: [] } };
        return { data: page([]) };
      },
      post: async (url: string, body: unknown) => {
        requests.push({ method: 'post', url, body });
        if (url === '/functions') return { data: { ...FN, ...(body as object), id: 'f3' } };
        if (url.endsWith('/test')) return { data: RUN };
        if (url.endsWith('/publish')) return { data: { ...FN, publishedVersion: 3, hasDraftChanges: false } };
        return { data: { id: 'w9' } };
      },
      patch: async (url: string, body: unknown) => {
        requests.push({ method: 'patch', url, body });
        return { data: { ...FN, ...(body as object) } };
      },
      put: async (url: string, body: unknown) => {
        requests.push({ method: 'put', url, body });
        return { data: FN };
      },
      delete: async (url: string) => {
        requests.push({ method: 'delete', url });
        return { data: FN };
      },
    },
  };
});

const auth = vi.hoisted(() => ({ permissions: new Set<string>() }));
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', firstName: 'Amina', lastName: 'Admin' }, can: (p: string) => auth.permissions.has('*') || auth.permissions.has(p) }),
}));

function Location() {
  const { pathname, search } = useLocation();
  return <div data-testid="location">{pathname + search}</div>;
}

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/settings/automation" element={<AutomationPage />} />
            <Route path="/settings/automation/functions/:id" element={<FunctionPage />} />
            <Route path="/settings/automation/workflows/:id" element={<WorkflowEditorPage />} />
          </Routes>
          <Location />
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  requests.length = 0;
  auth.permissions = new Set(['*']);
  localStorage.clear();
});

describe('Functions tab', () => {
  it('lists functions with their version, last run and failures, and creates one', async () => {
    const user = userEvent.setup();
    renderAt('/settings/automation?tab=functions');
    await screen.findByRole('link', { name: 'Score lead' });
    const table = screen.getByRole('table', { name: 'Functions' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(within(rows[0]!).getByRole('link', { name: 'Score lead' })).toHaveAttribute('href', '/settings/automation/functions/f1');
    expect(within(rows[0]!).getByText('Version 2 · draft changed')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('3 failed in 24 h')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Draft only', { selector: 'span' })).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Off')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'New function' }));
    const dialog = await screen.findByRole('dialog', { name: 'New function' });
    // The category comes first; the module is only asked for automation functions.
    expect(within(dialog).queryByRole('combobox', { name: 'Module' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: /^Automation/ }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Label' }), 'Enrich company');
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('enrich_company');
    await user.click(within(dialog).getByRole('combobox', { name: 'Module' }));
    await user.click(await screen.findByRole('option', { name: 'Leads' }));
    await user.click(within(dialog).getByRole('button', { name: 'Create function' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'post' && r.url === '/functions')?.body).toEqual({ category: 'automation', label: 'Enrich company', name: 'enrich_company', module: 'leads', description: null }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/settings/automation/functions/f3'));
  });

  it('is hidden without functions:read, and read-only without the Admin role', async () => {
    auth.permissions = new Set(['automation:read']);
    renderAt('/settings/automation?tab=functions');
    expect(await screen.findByRole('tab', { name: 'Workflows' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Functions' })).not.toBeInTheDocument();

    auth.permissions = new Set(['automation:read', 'functions:read']);
    renderAt('/settings/automation?tab=functions');
    expect(await screen.findByRole('table', { name: 'Functions' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New function' })).not.toBeInTheDocument();
  });

  it('turns labels into names', () => {
    expect(nameFrom('Score lead (v2)!')).toBe('score_lead_v2');
    expect(nameFrom('  2 Fast ')).toBe('fast');
  });
});

describe('function page', () => {
  it('saves the draft, tests it, and shows the run with simulated writes', async () => {
    const user = userEvent.setup();
    // A function of a module needs a record to test with.
    renderAt('/settings/automation/functions/f1');
    expect(await screen.findByRole('heading', { name: 'Score lead', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Version 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run test' })).toBeDisabled();

    renderAt('/settings/automation/functions/f4');
    expect(await screen.findByText(/Runs as when an API app calls it/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Request body (JSON)' })).toHaveValue('{}');
    const editor = await screen.findByRole('textbox', { name: 'Code of No module' });
    await user.type(editor, '// changed');
    // Outside requests are real in tests: confirmed once.
    await user.click(screen.getByRole('button', { name: 'Save and test' }));
    const warn = await screen.findByRole('dialog', { name: 'This test makes real outside requests' });
    expect(warn).toHaveTextContent('api.rates.io');
    await user.click(within(warn).getByRole('button', { name: 'Run the test' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'patch')).toMatchObject({ url: '/functions/f4', body: { code: expect.stringContaining('// changed') } }));
    await waitFor(() => expect(requests.find((r) => r.method === 'post' && r.url === '/functions/f4/test')).toMatchObject({ body: { recordId: null, input: {} } }));
    expect(await screen.findByText('Scored 87')).toBeInTheDocument();
    expect(screen.getByText('Simulated: not saved')).toBeInTheDocument();
    expect(screen.getByLabelText('Result')).toHaveTextContent('"priority": "High"');
    expect(localStorage.getItem('rifcrm.function.f4.outsideTestAck')).toBe('1');
  });

  it('publishes with a note', async () => {
    const user = userEvent.setup();
    renderAt('/settings/automation/functions/f1');
    await user.click(await screen.findByRole('button', { name: 'Publish' }));
    const dialog = await screen.findByRole('dialog', { name: 'Publish version 3' });
    expect(dialog).toHaveTextContent('Score new leads');
    await user.type(within(dialog).getByRole('textbox', { name: 'Note' }), 'Use the new rates');
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(requests).toContainEqual({ method: 'post', url: '/functions/f1/publish', body: { note: 'Use the new rates' } }));
  });

  it('manages settings and secrets, and lists the workflows using it', async () => {
    const user = userEvent.setup();
    renderAt('/settings/automation/functions/f1?tab=settings');
    expect(await screen.findByRole('link', { name: 'Score new leads' })).toHaveAttribute('href', '/settings/automation/workflows/w1');
    expect(screen.getByRole('combobox', { name: 'Module' })).toHaveAttribute('aria-disabled', 'true');
    await user.type(screen.getByRole('combobox', { name: 'Allowed domains' }), '*.example.com{enter}');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'patch')).toMatchObject({ url: '/functions/f1', body: { domains: ['api.rates.io', '*.example.com'], module: 'leads' } }));

    // The second "Name" is the new secret's (the first is the function's, which can't change).
    expect(screen.getAllByRole('textbox', { name: 'Name' })[0]).toBeDisabled();
    await user.type(screen.getAllByRole('textbox', { name: 'Name' }).at(-1)!, 'WEBHOOK_TOKEN');
    await user.type(screen.getByLabelText('Value'), 's3cret');
    await user.click(screen.getByRole('button', { name: 'Save secret' }));
    await waitFor(() => expect(requests).toContainEqual({ method: 'put', url: '/functions/f1/secrets/WEBHOOK_TOKEN', body: { value: 's3cret' } }));
    await user.click(screen.getByRole('button', { name: 'Delete secret API_KEY' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(requests).toContainEqual({ method: 'delete', url: '/functions/f1/secrets/API_KEY' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // In use: it can't be deleted.
    expect(screen.getByRole('button', { name: 'Delete function' })).toBeDisabled();
  });

  it('shows versions and restores one as the draft', async () => {
    const user = userEvent.setup();
    renderAt('/settings/automation/functions/f1?tab=versions');
    expect(await screen.findByText('Better')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Restore as draft' })[1]!);
    await waitFor(() => expect(requests).toContainEqual({ method: 'post', url: '/functions/f1/versions/1/restore', body: undefined }));
  });

  it('lists runs and opens one, keeping it in the address', async () => {
    const user = userEvent.setup();
    renderAt('/settings/automation/functions/f1?tab=runs');
    const runs = await screen.findByRole('table', { name: 'Function runs' });
    expect(await within(runs).findByText('Line 3: TypeError: x is null')).toBeInTheDocument();
    await user.click(within(runs).getAllByRole('row')[1]!);
    expect(screen.getByTestId('location')).toHaveTextContent('run=r9');
    const dialog = await screen.findByRole('dialog', { name: 'Run of Score lead' });
    expect(await within(dialog).findByText('Scored 87')).toBeInTheDocument();
  });

  it('is read-only with functions:read alone', async () => {
    auth.permissions = new Set(['functions:read']);
    renderAt('/settings/automation/functions/f1');
    expect(await screen.findByRole('textbox', { name: 'Code of Score lead' })).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save draft' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /test/i })).not.toBeInTheDocument();
  });
});

describe('Run a function in workflows', () => {
  it('adds the action with a published function of the module', async () => {
    const user = userEvent.setup();
    renderAt('/settings/automation/workflows/new');
    await user.type(await screen.findByRole('textbox', { name: 'Workflow name' }), 'Score new leads');
    await user.click(screen.getByRole('combobox', { name: 'Module' }));
    await user.click(await screen.findByRole('option', { name: leads.displayName }));
    await user.click(screen.getByRole('button', { name: 'Add action' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Run a function' }));
    const action = screen.getByRole('region', { name: 'Action 1: Run a function' });
    await user.click(within(action).getByRole('combobox', { name: 'Function' }));
    expect(await screen.findByRole('option', { name: 'Draft only (not published) · off' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('option', { name: 'Score lead (version 2)' }));
    expect(within(action).getByRole('link', { name: 'Open “Score lead”' })).toHaveAttribute('href', '/settings/automation/functions/f1');
    await user.click(screen.getByRole('button', { name: 'Create workflow' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'post' && r.url === '/automation/workflows')?.body).toMatchObject({ actions: [{ type: 'function', functionId: 'f1', applyUpdates: true }] }));
  });
});
