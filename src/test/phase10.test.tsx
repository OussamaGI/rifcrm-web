/** Phase 10: API apps (API-1 … API-5, API-13, API-14). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router';
import { App } from '../App';
import type { ApiApp, ScopeResource } from '../api/types';
import { NotifierProvider } from '../components/Notifier';
import { describeScopes } from '../pages/admin/apiApps/helpers';

const CATALOG: ScopeResource[] = [
  { resource: 'users', label: 'Users (directory)', group: 'system', actions: ['read'] },
  { resource: 'modules', label: 'Module metadata', group: 'system', actions: ['read'] },
  { resource: 'leads', label: 'Leads', group: 'crm', actions: ['create', 'read', 'update', 'delete', 'export', 'view_all'] },
  { resource: 'contacts', label: 'Contacts', group: 'crm', actions: ['create', 'read', 'update', 'delete', 'export', 'view_all'] },
];

const APP: ApiApp = {
  id: 'a1', orgId: 'o1', name: 'ERP sync', description: 'Nightly sync', type: 'server', clientId: 'rfc_client123', active: true,
  scopes: ['leads:*', 'modules:read'], redirectUris: [], allowedOrigins: [], rateLimit: 600, appUserId: 'au1', createdById: 'u1',
  createdBy: { id: 'u1', firstName: 'Mo', lastName: 'Test', email: 'mo@example.com' } as ApiApp['createdBy'],
  appUser: { id: 'au1', firstName: 'ERP sync', lastName: 'API app', status: 'ACTIVE' },
  role: { id: 'r2', name: 'sales_rep', displayName: 'Sales Rep' },
  secrets: [{ id: 's1', hint: 'Ab9z', createdAt: '2026-12-10T10:00:00Z', lastUsedAt: null }],
  activeTokens: 2, grantCount: 0, lastUsedAt: '2026-12-11T09:00:00Z', createdAt: '2026-12-10T10:00:00Z', updatedAt: '2026-12-10T10:00:00Z',
};

const mock = vi.hoisted(() => ({
  apps: [] as unknown[],
  calls: [] as { method: string; url: string; body?: unknown }[],
  org: { id: 'o1', name: 'Acme', slug: 'acme', userCount: 3, apiEnabled: true, createdAt: '2026-01-01T00:00:00Z' },
  users: [] as unknown[],
}));

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  const page = (data: unknown[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: 1 } });
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        mock.calls.push({ method: 'get', url });
        if (url === '/notifications/unread-count') return { data: { count: 0 } };
        if (url === '/modules') return { data: { data: [] } };
        if (url === '/api-apps') return { data: { data: mock.apps } };
        if (url === '/api-apps/scopes') return { data: { data: CATALOG } };
        if (url === '/api-apps/a1') return { data: mock.apps.find((a) => (a as ApiApp).id === 'a1') ?? APP };
        if (url.endsWith('/usage')) return { data: { days: [], total: 0, errors: 0, errorRate: null, lastUsedAt: null, recent: [] } };
        if (url === '/roles') return { data: { data: [{ id: 'r1', name: 'admin', displayName: 'Admin', permissions: ['*'] }, { id: 'r2', name: 'sales_rep', displayName: 'Sales Rep', permissions: [] }] } };
        if (url === '/organization') return { data: mock.org };
        if (url === '/users') return { data: page(mock.users) };
        return { data: page([]) };
      },
      post: async (url: string, body?: unknown) => {
        mock.calls.push({ method: 'post', url, body });
        if (url === '/api-apps') return { data: { ...APP, ...(body as object), secret: 'rfs_onlyonce' } };
        if (url === '/api-apps/a1/revoke-tokens') return { data: { revoked: 2 } };
        if (url === '/api-apps/a1/secrets') return { data: { id: 's2', hint: 'Zz11', createdAt: '2026-12-12T00:00:00Z', lastUsedAt: null, secret: 'rfs_second' } };
        return { data: {} };
      },
      patch: async (url: string, body?: unknown) => {
        mock.calls.push({ method: 'patch', url, body });
        if (url === '/organization') return { data: { ...mock.org, ...(body as object) } };
        return { data: { ...APP, ...(body as object) } };
      },
      delete: async (url: string) => {
        mock.calls.push({ method: 'delete', url });
        return { data: {} };
      },
    },
  };
});

const auth = vi.hoisted(() => ({ permissions: new Set<string>() }));
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', firstName: 'Mo', lastName: 'Test', email: 'mo@example.com', roles: [] },
    initializing: false,
    can: (p: string) => auth.permissions.has(p),
    logout: async () => {},
  }),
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
          <App />
          <Location />
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

const ADMIN = ['api_apps:read', 'api_apps:create', 'api_apps:update', 'api_apps:delete', 'organization:update', 'organization:read', 'users:read', 'users:update', 'audit_logs:read'];

beforeEach(() => {
  mock.apps = [];
  mock.calls = [];
  mock.users = [];
  mock.org = { ...mock.org, apiEnabled: true };
  auth.permissions = new Set(ADMIN);
});

describe('scope summaries', () => {
  it('describes scopes per resource', () => {
    expect(describeScopes(['leads:*', 'modules:read', 'contacts:read', 'contacts:export'], CATALOG)).toEqual([
      'Module metadata: read',
      'Leads: all',
      'Contacts: read, export',
    ]);
    expect(describeScopes(['*'], CATALOG)).toEqual(['Everything, including future modules']);
  });
});

describe('API apps', () => {
  it('appears on the Settings page under Integrations', async () => {
    renderAt('/settings');
    const region = await screen.findByRole('region', { name: 'Integrations' });
    expect(within(region).getByRole('link', { name: /API apps/ })).toHaveAttribute('href', '/settings/api-apps');
  });

  it('creates an app, shows its secret once, then opens it', async () => {
    renderAt('/settings/api-apps');
    expect(await screen.findByText('No API apps yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'New app' }));
    const dialog = await screen.findByRole('dialog', { name: 'New API app' });
    const create = within(dialog).getByRole('button', { name: 'Create app' });
    expect(create).toBeDisabled();

    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'ERP sync');
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Role' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Sales Rep' }));
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Leads: all' }));
    expect(create).toBeEnabled();
    await userEvent.click(create);

    const post = mock.calls.find((c) => c.method === 'post' && c.url === '/api-apps');
    expect(post?.body).toEqual({ name: 'ERP sync', description: null, type: 'server', roleId: 'r2', rateLimit: 600, redirectUris: [], scopes: ['leads:*', 'modules:read'] });

    const secret = await screen.findByRole('dialog', { name: 'ERP sync is ready' });
    expect(within(secret).getByText('rfs_onlyonce')).toBeInTheDocument();
    expect(within(secret).getByText('rfc_client123')).toBeInTheDocument();
    expect(within(secret).getByText(/won't be able to see it again/)).toBeInTheDocument();
    await userEvent.click(within(secret).getByRole('button', { name: "I've copied the secret" }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/settings/api-apps/a1'));
  });

  it('lists apps and warns when API access is off', async () => {
    mock.apps = [APP];
    mock.org = { ...mock.org, apiEnabled: false };
    renderAt('/settings/api-apps');
    const table = await screen.findByRole('table', { name: 'API apps' });
    expect(within(table).getByRole('link', { name: 'ERP sync' })).toBeInTheDocument();
    expect(within(table).getByText('Active')).toBeInTheDocument();
    expect(await screen.findByText(/API access is turned off/)).toBeInTheDocument();
  });

  it('shows credentials and manages secrets, tokens and status on the app page', async () => {
    mock.apps = [APP];
    renderAt('/settings/api-apps/a1');
    expect(await screen.findByRole('heading', { name: 'ERP sync', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('rfc_client123')).toBeInTheDocument();
    expect(screen.getByText('rfs_…Ab9z')).toBeInTheDocument();
    expect(screen.getByText('Leads: all')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'What this app did' })).toHaveAttribute('href', '/settings/audit-log?appId=a1');
    // The secret is never shown again.
    expect(screen.queryByText(/rfs_onlyonce/)).not.toBeInTheDocument();

    // A second secret, shown once.
    await userEvent.click(screen.getByRole('button', { name: 'New secret' }));
    expect(await screen.findByRole('dialog', { name: 'New client secret' })).toHaveTextContent('rfs_second');
    await userEvent.click(screen.getByRole('button', { name: "I've copied the secret" }));

    // Revoke all tokens, after confirming.
    await userEvent.click(screen.getByRole('button', { name: 'Revoke all tokens' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Revoke all tokens?' })).getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(mock.calls.some((c) => c.method === 'post' && c.url === '/api-apps/a1/revoke-tokens')).toBe(true));

    // Disable.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole('switch', { name: /Active/ }));
    await waitFor(() => expect(mock.calls).toContainEqual({ method: 'patch', url: '/api-apps/a1', body: { active: false } }));
  });

  it('is read-only without api_apps:update', async () => {
    mock.apps = [APP];
    auth.permissions = new Set(['api_apps:read']);
    renderAt('/settings/api-apps/a1');
    expect(await screen.findByText('rfc_client123')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New secret' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete app' })).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /Active/ })).toBeDisabled();
  });
});

describe('app users and API access elsewhere', () => {
  it('labels app users in the directory and links them to their app', async () => {
    mock.users = [
      { id: 'au1', orgId: 'o1', email: 'app-a1@api-apps.invalid', firstName: 'ERP sync', lastName: 'API app', status: 'ACTIVE', roles: [{ id: 'r2', name: 'sales_rep', displayName: 'Sales Rep' }], manager: null, isApp: true, apiApp: { id: 'a1', name: 'ERP sync' } },
    ];
    renderAt('/settings/users');
    const row = (await screen.findByText('ERP sync API app')).closest('tr')!;
    expect(within(row).getByText('App')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Manage app' })).toHaveAttribute('href', '/settings/api-apps/a1');
    expect(within(row).queryByRole('button', { name: /Actions for/ })).not.toBeInTheDocument();
  });

  it('turns API access off from the Organization page', async () => {
    renderAt('/settings/organization');
    const toggle = await screen.findByRole('switch', { name: 'On' });
    await userEvent.click(toggle);
    await waitFor(() => expect(mock.calls).toContainEqual({ method: 'patch', url: '/organization', body: { apiEnabled: false } }));
  });
});
