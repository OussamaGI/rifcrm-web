/** Phase 8: custom reports (RPT-7 … RPT-10). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { CustomReport, ModuleDef, ReportResult } from '../api/types';
import { NotifierProvider } from '../components/Notifier';
import { describeFilter, draftToFilter, relativeLabel } from '../crm/filters';
import { ReportsHomePage } from '../pages/reports/ReportsHomePage';
import { ReportBuilderPage } from '../pages/reports/custom/ReportBuilderPage';
import { ReportViewPage } from '../pages/reports/custom/ReportViewPage';
import { columnOptions, formatGroupKey, relationCandidates, summaryAllowed, emptyDefinition } from '../pages/reports/custom/helpers';
import modules from './fixtures/modules.json';

const allModules = modules.data as unknown as ModuleDef[];
const byName = (n: string) => allModules.find((m) => m.name === n)!;

const REPORT: CustomReport = {
  id: 'rep1',
  name: 'Pipeline by stage',
  description: 'Open deals with their account',
  module: 'opportunities',
  modules: ['opportunities', 'accounts'],
  grouped: true,
  visibility: 'org',
  roleIds: [],
  owner: { id: 'u1', firstName: 'Ada', lastName: 'Admin' },
  isOwner: true,
  canEdit: true,
  canDelete: true,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-02T10:00:00Z',
};

const RESULT: ReportResult = {
  report: REPORT,
  columns: [
    { key: 'p.name', source: 'p', field: 'name', label: 'Opportunity Name', type: 'text', module: 'opportunities' },
    { key: 'p.amount', source: 'p', field: 'amount', label: 'Amount', type: 'currency', module: 'opportunities' },
    { key: 'r1.name', source: 'r1', field: 'name', label: 'Account › Account Name', type: 'text', module: 'accounts' },
  ],
  groupBy: [{ key: 'p.stage', label: 'Stage', type: 'picklist', interval: null }],
  summaries: [{ key: 'p.amount:sum', label: 'Amount', fn: 'sum' }],
  child: null,
  rows: [
    { ids: { p: 'o1', r1: 'a1' }, cells: { 'p.name': 'Acme renewal', 'p.amount': 1000, 'r1.name': 'Acme' } },
    { ids: { p: 'o2' }, cells: { 'p.name': 'Globex deal', 'p.amount': 2500, 'r1.name': null } },
  ],
  groups: [
    { level: 1, keys: ['Proposal'], count: 1, values: { 'p.amount:sum': 1000 } },
    { level: 1, keys: [null], count: 1, values: { 'p.amount:sum': 2500 } },
  ],
  totals: { level: 0, keys: [], count: 2, values: { 'p.amount:sum': 3500 } },
  truncated: false,
  meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
  generatedAt: '2026-12-07T10:00:00Z',
};

const requests = vi.hoisted(() => [] as { method: string; url: string; body?: unknown }[]);

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        requests.push({ method: 'get', url });
        if (url === '/modules') return { data: modules };
        if (url === '/reports/custom') return { data: { data: [REPORT] } };
        if (url === '/reports/custom/rep1/run') return { data: RESULT };
        if (url === '/reports/custom/rep1') return { data: { ...REPORT, definition: { ...emptyDefinition('opportunities'), columns: [{ source: 'p', field: 'name' }] } } };
        return { data: { data: [] } };
      },
      post: async (url: string, body: unknown) => {
        requests.push({ method: 'post', url, body });
        if (url === '/reports/custom/run') return { data: { ...RESULT, report: undefined } };
        return { data: { ...REPORT, id: 'new1' } };
      },
      patch: async (url: string, body: unknown) => {
        requests.push({ method: 'patch', url, body });
        return { data: REPORT };
      },
    },
  };
});

const auth = vi.hoisted(() => ({ permissions: new Set<string>() }));
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', firstName: 'Ada', lastName: 'Admin' }, can: (p: string) => auth.permissions.has(p) }),
}));

function Location() {
  const l = useLocation();
  return <div data-testid="location">{l.pathname + l.search}</div>;
}

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/reports" element={<ReportsHomePage />} />
            <Route path="/reports/team" element={<div>Team report</div>} />
            <Route path="/reports/new" element={<ReportBuilderPage />} />
            <Route path="/reports/:id" element={<ReportViewPage />} />
            <Route path="/reports/:id/edit" element={<ReportBuilderPage />} />
          </Routes>
          <Location />
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  requests.length = 0;
  auth.permissions = new Set(['reports:read', 'reports:create', 'reports:export', 'roles:read']);
});

describe('report helpers', () => {
  it('offers parent and child modules through reference fields', () => {
    const labels = relationCandidates(byName('opportunities'), allModules).map((c) => `${c.kind}:${c.label}`);
    expect(labels).toEqual(expect.arrayContaining(['parent:Account (Account)', 'parent:Primary Contact (Contact)', 'child:Tasks (by Related To)']));
    const children = relationCandidates(byName('accounts'), allModules).filter((c) => c.kind === 'child').map((c) => c.module);
    expect(children).toEqual(expect.arrayContaining(['contacts', 'opportunities', 'tasks', 'activities']));
  });

  it('labels related columns by their module, and refuses sums a child would repeat', () => {
    const def = { ...emptyDefinition('accounts'), relations: [{ key: 'r1' as const, kind: 'child' as const, module: 'opportunities', field: 'accountId' }] };
    const options = columnOptions(def, allModules);
    expect(options.find((o) => o.key === 'r1.amount')?.label).toBe('Opportunities › Amount');
    expect(options.find((o) => o.key === 'p.owner')?.label).toBe('Owner');
    expect(summaryAllowed(def, 'r1', 'sum')).toBe(true);
    expect(summaryAllowed(def, 'p', 'sum')).toBe(false);
    expect(summaryAllowed(def, 'p', 'max')).toBe(true);
  });

  it('names periods and relative dates', () => {
    expect(formatGroupKey('date', 'quarter', '2026-10-01')).toBe('Q4 2026');
    expect(formatGroupKey('date', 'year', '2026-01-01')).toBe('2026');
    expect(formatGroupKey('picklist', null, null)).toBe('(empty)');
    expect(relativeLabel('last_45_days')).toBe('Last 45 days');
    const opps = byName('opportunities');
    const f = draftToFilter(opps, { field: 'closeDate', op: 'eq', value: 'this_month' })!;
    expect(f).toEqual({ field: 'closeDate', op: 'eq', value: 'this_month' });
    expect(describeFilter(opps, f)).toBe('Expected Close Date is this month');
  });
});

describe('custom report pages', () => {
  it('lists built-in and custom reports, and sends old team report links to the team report', async () => {
    renderAt('/reports');
    const table = await screen.findByRole('table', { name: 'Custom reports' });
    expect(within(table).getByRole('link', { name: 'Pipeline by stage' })).toHaveAttribute('href', '/reports/rep1');
    expect(within(table).getByText('Everyone')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Team performance/ })).toHaveAttribute('href', '/reports/team');
    expect(screen.getByRole('link', { name: 'New report' })).toBeInTheDocument();

    renderAt('/reports?range=last_month');
    await waitFor(() => expect(screen.getAllByTestId('location').at(-1)).toHaveTextContent('/reports/team?range=last_month'));
  });

  it('shows a report with its summary, totals and records', async () => {
    renderAt('/reports/rep1');
    const summary = await screen.findByRole('table', { name: 'Pipeline by stage summary' });
    const rows = within(summary).getAllByRole('row').map((r) => r.textContent);
    expect(rows).toEqual(['StageRecordsSum of Amount', 'Proposal11,000', '(empty)12,500', 'Total23,500']);
    const records = screen.getByRole('table', { name: 'Pipeline by stage records' });
    expect(within(records).getByRole('link', { name: 'Acme renewal' })).toHaveAttribute('href', '/opportunities/o1');
    expect(within(records).getByRole('link', { name: 'Acme' })).toHaveAttribute('href', '/accounts/a1');
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/reports/rep1/edit');
  });

  it('builds a report with a related module, columns, grouping and a summary', async () => {
    renderAt('/reports/new');
    await userEvent.type(await screen.findByRole('textbox', { name: 'Report name' }), 'Deals');
    await userEvent.click(screen.getByRole('button', { name: 'Create report' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Describe what the report shows.');
    await userEvent.type(screen.getByRole('textbox', { name: 'Description' }), 'Deals with their account');

    await userEvent.click(screen.getByRole('combobox', { name: 'Primary module' }));
    await userEvent.click(screen.getByRole('option', { name: 'Opportunities' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'Add a related module' }));
    await userEvent.click(screen.getByRole('option', { name: /Account \(Account\)/ }));

    for (const [typed, option] of [['Opportunity Name', 'Opportunity Name'], ['Account Name', 'Account › Account Name']] as const) {
      await userEvent.type(screen.getByRole('combobox', { name: 'Add a column' }), typed);
      await userEvent.click(screen.getByRole('option', { name: option }));
    }
    expect(within(screen.getByRole('list', { name: 'Report columns' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Opportunity Name', 'Account › Account Name']);

    await userEvent.type(screen.getByRole('combobox', { name: 'Add a grouping' }), 'Stage');
    await userEvent.click(screen.getByRole('option', { name: 'Stage' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add summary' }));

    await userEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(await screen.findByRole('table', { name: 'Preview summary' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Create report' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/reports/new1'));
    const saved = requests.find((r) => r.method === 'post' && r.url === '/reports/custom')!.body as Record<string, unknown>;
    expect(saved).toMatchObject({
      name: 'Deals',
      description: 'Deals with their account',
      visibility: 'private',
      definition: {
        module: 'opportunities',
        relations: [{ key: 'r1', kind: 'parent', module: 'accounts', field: 'accountId' }],
        columns: [{ source: 'p', field: 'name' }, { source: 'r1', field: 'name' }],
        groupBy: [{ source: 'p', field: 'stage' }],
        summaries: [{ source: 'p', field: 'amount', fn: 'sum' }],
        filters: [],
      },
    });
  });

  it('loads a saved report for editing and saves it with PATCH', async () => {
    renderAt('/reports/rep1/edit');
    expect(await screen.findByDisplayValue('Pipeline by stage')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save report' }));
    await waitFor(() => expect(requests.some((r) => r.method === 'patch' && r.url === '/reports/custom/rep1')).toBe(true));
  });
});
