/** Phase 9: custom dashboards (RPT-11 … RPT-14). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { Dashboard, WidgetData } from '../api/types';
import { NotifierProvider } from '../components/Notifier';
import { DashboardPage } from '../pages/dashboards/DashboardPage';
import { foldCategories, matrix, niceTicks, orderKeys } from '../pages/dashboards/charts/shared';
import { widgetFromReport, widgetProblems } from '../pages/dashboards/widgetMeta';
import modules from './fixtures/modules.json';

const stageDim = { key: 'p.stage', label: 'Stage', type: 'picklist', interval: null, options: ['Prospecting', 'Proposal', 'Closed Won'] };
const monthDim = { key: 'p.closeDate', label: 'Close date', type: 'date', interval: 'month' as const };
const sum = { key: 'p.amount:sum', label: 'Amount', fn: 'sum' as const };
const group = (keys: (string | null)[], amount: number, count = 1) => ({ level: keys.length, keys, count, values: { 'p.amount:sum': amount } });

const DASHBOARD: Dashboard = {
  id: 'd1',
  name: 'Sales overview',
  description: 'Weekly review',
  widgetCount: 2,
  visibility: 'org',
  roleIds: [],
  owner: { id: 'u1', firstName: 'Ada', lastName: 'Admin' },
  isOwner: true,
  canEdit: true,
  canDelete: true,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-02T10:00:00Z',
  widgets: [
    { id: 'w1', title: 'Pipeline value', type: 'summary', width: 'third', query: { module: 'opportunities', relations: [], filters: [] }, dimensions: [], measures: [{ fn: 'sum', source: 'p', field: 'amount' }], options: { compare: { source: 'p', field: 'createdAt', period: 'month' } } },
    { id: 'w2', title: 'By stage', type: 'bar', width: 'half', query: { module: 'opportunities', relations: [], filters: [] }, dimensions: [{ source: 'p', field: 'stage' }], measures: [{ fn: 'sum', source: 'p', field: 'amount' }], options: {} },
  ],
};

const DATA: Record<string, WidgetData> = {
  w1: { type: 'summary', reportId: null, reportName: null, generatedAt: '', measures: [sum], dimensions: [], groups: [], totals: group([], 1500), comparison: { period: 'month', current: 1500, previous: 1000, change: 50 } },
  w2: { type: 'bar', reportId: null, reportName: null, generatedAt: '', measures: [sum], dimensions: [stageDim], groups: [group(['Proposal'], 1000), group(['Closed Won'], 500)], totals: group([], 1500), truncated: false },
};

const requests = vi.hoisted(() => [] as { method: string; url: string; body?: unknown }[]);
const others = vi.hoisted(() => ({ list: [] as unknown[] }));

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        requests.push({ method: 'get', url });
        if (url === '/modules') return { data: modules };
        if (url === '/dashboards') return { data: { data: [DASHBOARD, ...others.list] } };
        if (/^\/dashboards\/d\d$/.test(url)) return { data: { ...DASHBOARD, id: url.split('/').pop() } };
        const m = /^\/dashboards\/d1\/widgets\/(\w+)\/data$/.exec(url);
        if (m) return { data: DATA[m[1]!] };
        return { data: { data: [] } };
      },
      post: async (url: string, body: unknown) => {
        requests.push({ method: 'post', url, body });
        if (url === '/dashboards/widgets/preview') return { data: DATA.w2 };
        return { data: { ...DASHBOARD, id: 'd2', widgets: [] } };
      },
      patch: async (url: string, body: unknown) => {
        requests.push({ method: 'patch', url, body });
        return { data: { ...DASHBOARD, ...(body as object) } };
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
            <Route path="/dashboards/:id" element={<DashboardPage />} />
            <Route path="*" element={null} />
          </Routes>
          <Location />
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  requests.length = 0;
  others.list = [];
  auth.permissions = new Set(['reports:read', 'dashboards:create']);
});

describe('chart helpers', () => {
  it('uses whole-number ticks for counts and round ticks otherwise', () => {
    expect(niceTicks(0, 1, 4, true)).toEqual([0, 1]);
    expect(niceTicks(0, 1)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(niceTicks(0, 85_000)).toEqual([0, 25_000, 50_000, 75_000, 100_000]);
  });

  it('orders picklists by option and periods oldest first, empty last', () => {
    expect(orderKeys(stageDim, [{ key: 'Closed Won' }, { key: null }, { key: 'Prospecting' }]).map((x) => x.key)).toEqual(['Prospecting', 'Closed Won', null]);
    expect(orderKeys(monthDim, [{ key: '2027-01-01' }, { key: '2026-11-01' }]).map((x) => x.key)).toEqual(['2026-11-01', '2027-01-01']);
  });

  it('folds series beyond 8 into Other, only when values add up', () => {
    const owners = Array.from({ length: 10 }, (_, i) => `Owner ${i}`);
    const data: WidgetData = {
      type: 'bar', reportId: null, reportName: null, generatedAt: '', measures: [sum],
      dimensions: [monthDim, { key: 'p.owner', label: 'Owner', type: 'text', interval: null }],
      groups: owners.map((o, i) => group(['2026-12-01', o], (i + 1) * 10)),
    };
    const mx = matrix(data, 'p.amount:sum', 'sum');
    expect(mx.series).toHaveLength(8);
    expect(mx.series.at(-1)!.label).toBe('Other');
    expect(mx.values[0]!.at(-1)).toBe(10 + 20 + 30); // the three smallest
    expect(matrix(data, 'p.amount:sum', 'avg').series).toHaveLength(7);
    const slices = foldCategories(owners.map((o, i) => ({ key: o, label: o, value: i + 1 })), 8, 'count');
    expect(slices.items.at(-1)).toMatchObject({ label: 'Other', value: 1 + 2 + 3 });
  });

  it('builds widgets from reports and lists what a widget still needs', () => {
    const def = { module: 'opportunities', relations: [], columns: [], filters: [], groupBy: [{ source: 'p' as const, field: 'stage' }], summaries: [{ source: 'p' as const, field: 'amount', fn: 'sum' as const }], sort: [], showDetails: false };
    expect(widgetFromReport({ id: 'r1', name: 'Pipeline', definition: def }, 'pie')).toMatchObject({ reportId: 'r1', title: 'Pipeline', dimensions: [{ source: 'p', field: 'stage' }], measures: [{ fn: 'sum', field: 'amount' }] });
    expect(widgetFromReport({ id: 'r1', name: 'Pipeline', definition: def }, 'table')).toMatchObject({ width: 'full', dimensions: [], measures: [], options: { limit: 10 } });
    expect(widgetProblems({ title: '', type: 'heatmap', width: 'half', query: { module: 'leads', relations: [], filters: [] }, dimensions: [{ source: 'p', field: 'status' }], measures: [{ fn: 'count' }], options: {} }))
      .toEqual(['Give the widget a title.', 'Choose both groupings.']);
  });
});

describe('dashboard pages', () => {
  it('switches between Home and custom dashboards, and offers New dashboard', async () => {
    const other = { ...DASHBOARD, id: 'd9', name: 'Team targets', isOwner: false, owner: { id: 'u2', firstName: 'Mo', lastName: 'Manager' } };
    others.list = [other];
    renderAt('/dashboards/d1');
    const select = await screen.findByRole('combobox', { name: 'Dashboard' });
    await waitFor(() => expect(select).toHaveTextContent('Sales overview'));
    await userEvent.click(select);
    const options = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['HomeThe default dashboard', 'Sales overviewEveryone', 'Team targetsShared by Mo Manager']);
    await userEvent.click(screen.getByRole('option', { name: /Team targets/ }));
    expect(screen.getByTestId('location')).toHaveTextContent('/dashboards/d9');
    await userEvent.click(screen.getByRole('combobox', { name: 'Dashboard' }));
    await userEvent.click(screen.getByRole('option', { name: /Home/ }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });

  it('creates a dashboard from the New dashboard button', async () => {
    renderAt('/dashboards/d1');
    await userEvent.click(await screen.findByRole('button', { name: 'New dashboard' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Q1 review');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create dashboard' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/dashboards/d2?edit=1'));
    expect(requests.find((r) => r.method === 'post' && r.url === '/dashboards')!.body).toMatchObject({ name: 'Q1 review', visibility: 'private' });
  });

  it('shows each widget, switches a chart to a table and drills into a bar', async () => {
    renderAt('/dashboards/d1');
    const summary = await screen.findByRole('region', { name: 'Pipeline value' });
    await waitFor(() => expect(summary).toHaveTextContent('1,500'));
    expect(summary).toHaveTextContent('+50.0% vs last month (1,000)');

    const bar = screen.getByRole('region', { name: 'By stage' });
    await waitFor(() => expect(within(bar).getByRole('img', { name: 'By stage' })).toBeInTheDocument());
    await userEvent.click(within(bar).getByRole('button', { name: 'Show By stage as a table' }));
    const rows = within(bar).getAllByRole('row').map((r) => r.textContent);
    expect(rows).toEqual(['StageAmount', 'Proposal1,000', 'Closed Won500']);

    await userEvent.click(within(bar).getByRole('button', { name: 'Show By stage as a chart' }));
    const marks = within(bar).getByRole('img', { name: 'By stage' }).querySelectorAll('path');
    await userEvent.click(marks[0]!);
    const loc = screen.getByTestId('location').textContent!;
    expect(loc).toContain('/dashboards/d1/widgets/w2/records?');
    const params = new URLSearchParams(loc.split('?')[1]);
    expect(JSON.parse(params.get('keys')!)).toEqual(['Proposal']);
    expect(params.get('label')).toBe('Stage: Proposal');
  });

  it('arranges widgets in edit mode and saves the new order', async () => {
    renderAt('/dashboards/d1?edit=1');
    await userEvent.click(await screen.findByRole('button', { name: 'Move By stage earlier' }));
    await waitFor(() => expect(requests.some((r) => r.method === 'patch')).toBe(true));
    const body = requests.find((r) => r.method === 'patch')!.body as { widgets: { id: string }[] };
    expect(body.widgets.map((w) => w.id)).toEqual(['w2', 'w1']);
    expect(screen.getByRole('button', { name: 'Add widget' })).toBeInTheDocument();
  });

  it('adds a widget through the editor with a live preview', async () => {
    renderAt('/dashboards/d1?edit=1');
    await userEvent.click(await screen.findByRole('button', { name: 'Add widget' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Leads by status');
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Module' }));
    await userEvent.click(screen.getByRole('option', { name: 'Leads' }));
    await userEvent.type(within(dialog).getByRole('combobox', { name: 'Bars by' }), 'Lead Status');
    await userEvent.click(screen.getByRole('option', { name: 'Lead Status' }));
    await waitFor(() => expect(requests.some((r) => r.url === '/dashboards/widgets/preview')).toBe(true));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add widget' }));
    await waitFor(() => expect(requests.some((r) => r.method === 'patch')).toBe(true));
    const body = requests.find((r) => r.method === 'patch')!.body as { widgets: Record<string, unknown>[] };
    expect(body.widgets).toHaveLength(3);
    expect(body.widgets[2]).toMatchObject({ title: 'Leads by status', type: 'bar', query: { module: 'leads', relations: [], filters: [] }, dimensions: [{ source: 'p', field: 'status' }], measures: [{ fn: 'count' }] });
  });
});
