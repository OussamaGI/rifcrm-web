/** Phase 4: notification bell, reports page and their helpers. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { NotifierProvider } from '../components/Notifier';
import { NotificationBell, timeAgo } from '../components/NotificationBell';
import { ReportsPage } from '../pages/reports/ReportsPage';
import { intervalFor, presetRange } from '../pages/reports/ranges';
import { periodLabel } from '../pages/reports/TrendCharts';
import { formatMoneyMap } from '../utils/money';

const requests: { method: string; url: string; params?: Record<string, unknown>; body?: unknown }[] = [];
const now = new Date().toISOString();

const notifications = [
  { id: 'n1', type: 'record.assigned', title: 'Lead assigned to you: Lovelace', body: 'Assigned by Mo Manager', link: '/leads/l1', entityType: 'leads', entityId: 'l1', readAt: null, createdAt: now, actor: null },
  { id: 'n2', type: 'record.reminder', title: 'Reminder: Renewal call', body: 'Task · Due 2026-12-01', link: '/tasks/t1', entityType: 'tasks', entityId: 't1', readAt: null, createdAt: now, actor: null },
];

const figures = (won: number) => ({
  leads: { created: 3, converted: 1, open: 2 },
  opportunities: { open: 2, openAmount: { USD: 500 }, won: 1, wonAmount: { USD: won }, lost: 1, winRate: 50 },
  tasks: { completed: 4, open: 2, overdue: 1 },
  activities: { total: 5, completed: 3, byType: { Call: 4, Meeting: 1 } },
});
const user = (id: string, firstName: string, managerId: string | null) => ({ id, firstName, lastName: 'Test', jobTitle: null, avatarUrl: null, managerId });

const teamReport = {
  range: { from: '2026-11-01', to: '2026-11-29' },
  scope: 'team',
  members: [
    { user: user('u1', 'Mo', null), depth: 0, ...figures(1000) },
    { user: user('u2', 'Rae', 'u1'), depth: 1, ...figures(250) },
  ],
  totals: { ...figures(1250), opportunities: { open: 4, openAmount: { USD: 1000 }, won: 2, wonAmount: { USD: 1250 }, lost: 2, winRate: 50 } },
};
const trendReport = {
  range: teamReport.range,
  scope: 'team',
  interval: 'week',
  points: [
    { period: '2026-10-26', leadsCreated: 1, opportunitiesWon: 0, tasksCompleted: 2, activities: 3 },
    { period: '2026-11-02', leadsCreated: 2, opportunitiesWon: 2, tasksCompleted: 2, activities: 2 },
  ],
};

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      get: async (url: string, config?: { params?: Record<string, unknown> }) => {
        requests.push({ method: 'get', url, params: config?.params });
        if (url === '/notifications/unread-count') return { data: { count: 2 } };
        if (url === '/notifications') return { data: { data: notifications, meta: { page: 1, limit: 20, total: 2, totalPages: 1 }, unreadCount: 2 } };
        if (url === '/reports/team') return { data: teamReport };
        if (url === '/reports/trend') return { data: trendReport };
        return { data: { data: [] } };
      },
      post: async (url: string, body: unknown) => {
        requests.push({ method: 'post', url, body });
        return { data: { updated: 1, unreadCount: 1 } };
      },
    },
  };
});

const auth = vi.hoisted(() => ({ permissions: new Set<string>() }));
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', firstName: 'Mo', lastName: 'Test' }, can: (p: string) => auth.permissions.has(p) }),
}));

function Location() {
  return <div data-testid="location">{useLocation().pathname}</div>;
}

function renderAt(path: string, element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[path]}>
          {element}
          <Routes>
            <Route path="*" element={<Location />} />
          </Routes>
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  requests.length = 0;
  auth.permissions = new Set(['reports:read']);
});

describe('notification bell', () => {
  it('shows the unread count and opens a notification, marking it read', async () => {
    renderAt('/', <NotificationBell />);
    const bell = await screen.findByRole('button', { name: 'Notifications, 2 unread' });
    await userEvent.click(bell);
    const list = await screen.findByRole('list', { name: 'Notifications list' });
    expect(within(list).getByText('Reminder: Renewal call')).toBeInTheDocument();
    expect(requests.find((r) => r.url === '/notifications')?.params).toMatchObject({ unread: 'true' });

    await userEvent.click(within(list).getByText('Lead assigned to you: Lovelace'));
    await waitFor(() => expect(requests.find((r) => r.method === 'post')).toMatchObject({ url: '/notifications/read', body: { ids: ['n1'] } }));
    expect(screen.getByTestId('location')).toHaveTextContent('/leads/l1');
  });

  it('marks everything read', async () => {
    renderAt('/', <NotificationBell />);
    await userEvent.click(await screen.findByRole('button', { name: /Notifications, 2 unread/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Mark all read' }));
    await waitFor(() => expect(requests.some((r) => r.url === '/notifications/read-all')).toBe(true));
  });
});

describe('reports page', () => {
  it('renders KPIs, the trend and the team in hierarchy order', async () => {
    renderAt('/reports', <ReportsPage />);
    const table = await screen.findByRole('table', { name: 'Team performance' });
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Mo Test');
    expect(rows[2]).toHaveTextContent('Rae Test');
    expect(rows.at(-1)).toHaveTextContent(/Total/);
    expect(rows.at(-1)).toHaveTextContent('$1,250');
    expect(screen.getByText('Win rate', { selector: 'p' }).closest('div')).toHaveTextContent('50%');
    expect(screen.getByRole('img', { name: 'Leads created per week: 3 in total' })).toBeInTheDocument();
    // Without view_all everywhere there is no organization toggle, and no export without reports:export.
    expect(screen.queryByRole('group', { name: 'Report scope' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
    expect(requests.find((r) => r.url === '/reports/team')?.params).toMatchObject({ scope: 'team', ...presetRange('this_month') });
  });

  it('switches to the organization scope when allowed and offers the table view', async () => {
    auth.permissions = new Set(['reports:read', 'reports:export', 'leads:view_all', 'opportunities:view_all', 'tasks:view_all', 'activities:view_all']);
    renderAt('/reports?range=last_month', <ReportsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Organization' }));
    await waitFor(() => expect(requests.filter((r) => r.url === '/reports/team').at(-1)?.params).toMatchObject({ scope: 'org', ...presetRange('last_month') }));
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('switch', { name: 'Show as table' }));
    const trend = screen.getByRole('table', { name: 'Trend table' });
    expect(within(trend).getAllByRole('row')).toHaveLength(3);
  });
});

describe('report helpers', () => {
  it('computes preset ranges in UTC', () => {
    const at = new Date('2026-11-29T12:00:00Z');
    expect(presetRange('this_month', at)).toEqual({ from: '2026-11-01', to: '2026-11-29' });
    expect(presetRange('last_month', at)).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(presetRange('this_quarter', at)).toEqual({ from: '2026-10-01', to: '2026-11-29' });
    expect(presetRange('this_year', at)).toEqual({ from: '2026-01-01', to: '2026-11-29' });
    expect(presetRange('last_90', at).from).toBe('2026-09-01');
    expect(intervalFor('2026-11-01', '2026-11-29')).toBe('day');
    expect(intervalFor('2026-09-01', '2026-11-29')).toBe('week');
    expect(intervalFor('2026-01-01', '2026-11-29')).toBe('month');
  });

  it('formats money maps and relative times', () => {
    expect(formatMoneyMap({})).toBe('—');
    expect(formatMoneyMap({ EUR: 300, USD: 1200 })).toMatch(/^\$1,200 · €300$/);
    const t = Date.parse('2026-11-29T12:00:00Z');
    expect(timeAgo('2026-11-29T11:59:30Z', t)).toBe('just now');
    expect(timeAgo('2026-11-29T11:15:00Z', t)).toBe('45 min ago');
    expect(timeAgo('2026-11-27T12:00:00Z', t)).toBe('2 d ago');
    expect(periodLabel('2026-11-02', 'week')).toMatch(/^Week of Nov 2/);
  });
});
