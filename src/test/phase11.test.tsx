/** Phase 11: browser / mobile apps, the consent page and connected apps (API-1, API-7, API-8, API-9). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router';
import { App } from '../App';
import type { ApiApp, AuthorizeRequest, ScopeResource } from '../api/types';
import { NotifierProvider } from '../components/Notifier';
import { addressProblem } from '../pages/admin/apiApps/helpers';

const CATALOG: ScopeResource[] = [
  { resource: 'modules', label: 'Module metadata', group: 'system', actions: ['read'] },
  { resource: 'leads', label: 'Leads', group: 'crm', actions: ['create', 'read', 'update', 'delete', 'export', 'view_all'] },
];

const PUBLIC_APP: ApiApp = {
  id: 'p1', orgId: 'o1', name: 'Field app', description: null, type: 'public', clientId: 'rfc_public1', active: true,
  scopes: ['leads:*'], redirectUris: ['https://field.example.com/cb'], allowedOrigins: ['https://field.example.com'], rateLimit: 600,
  appUserId: null, createdById: 'u1', createdBy: null, appUser: null, role: null, secrets: [], activeTokens: 1, grantCount: 1,
  lastUsedAt: null, createdAt: '2026-12-13T10:00:00Z', updatedAt: '2026-12-13T10:00:00Z',
};

const CONSENT: AuthorizeRequest = {
  status: 'consent',
  app: { name: 'Field app', description: 'Log visits from your phone', type: 'public' },
  organization: { name: 'Acme' },
  scopes: ['leads:*'],
  access: [{ label: 'Leads', detail: 'create, view and edit', missing: ['delete'] }],
  alreadyApproved: false,
};

const httpError = (status: number, code: string, message: string) =>
  Object.assign(new Error(message), { isAxiosError: true, response: { status, data: { error: { code, message } } } });

const mock = vi.hoisted(() => ({
  calls: [] as { method: string; url: string; body?: unknown }[],
  authorize: null as unknown,
  authorizeError: null as unknown,
  grants: [] as unknown[],
}));

const leave = vi.hoisted(() => ({ to: [] as string[] }));
vi.mock('../pages/oauth/leave', () => ({ leaveTo: (url: string) => leave.to.push(url) }));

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
        if (url === '/api-apps') return { data: { data: [] } };
        if (url === '/api-apps/scopes') return { data: { data: CATALOG } };
        if (url === '/api-apps/p1') return { data: PUBLIC_APP };
        if (url === '/api-apps/p1/grants') {
          return { data: { data: [{ id: 'g1', user: { id: 'u2', firstName: 'Rae', lastName: 'Rep', email: 'rae@acme.test', status: 'ACTIVE' }, scopes: ['leads:*'], createdAt: '2026-12-13T10:00:00Z', lastUsedAt: null }] } };
        }
        if (url.endsWith('/usage')) return { data: { days: [], total: 0, errors: 0, errorRate: null, lastUsedAt: null, recent: [] } };
        if (url === '/roles') return { data: { data: [{ id: 'r2', name: 'sales_rep', displayName: 'Sales Rep', permissions: [] }] } };
        if (url === '/organization') return { data: { id: 'o1', name: 'Acme', apiEnabled: true } };
        if (url.startsWith('/oauth/authorize')) {
          if (mock.authorizeError) throw mock.authorizeError;
          return { data: mock.authorize };
        }
        if (url === '/oauth/grants') return { data: { data: mock.grants } };
        return { data: page([]) };
      },
      post: async (url: string, body?: unknown) => {
        mock.calls.push({ method: 'post', url, body });
        if (url === '/api-apps') return { data: { ...PUBLIC_APP, ...(body as object) } };
        if (url === '/oauth/authorize') {
          const decision = (body as { decision: string }).decision;
          return { data: { redirectTo: decision === 'allow' ? 'https://field.example.com/cb?code=abc&state=s1' : 'https://field.example.com/cb?error=access_denied&state=s1' } };
        }
        return { data: {} };
      },
      patch: async (url: string, body?: unknown) => {
        mock.calls.push({ method: 'patch', url, body });
        return { data: {} };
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
    user: { id: 'u1', firstName: 'Mo', lastName: 'Test', email: 'mo@acme.test', roles: [], permissions: [], emailNotifications: true },
    initializing: false,
    can: (p: string) => auth.permissions.has(p),
    logout: async () => {},
    reloadUser: async () => {},
  }),
}));

function Location() {
  const { pathname } = useLocation();
  return <div data-testid="location">{pathname}</div>;
}

function renderAt(path: string | { pathname: string; search?: string; state?: unknown }) {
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

const AUTHORIZE = '/oauth/authorize?response_type=code&client_id=rfc_public1&redirect_uri=https%3A%2F%2Ffield.example.com%2Fcb&state=s1&code_challenge=abc&code_challenge_method=S256';

beforeEach(() => {
  mock.calls = [];
  mock.authorize = CONSENT;
  mock.authorizeError = null;
  mock.grants = [];
  leave.to = [];
  auth.permissions = new Set(['api_apps:read', 'api_apps:create', 'api_apps:update', 'api_apps:delete']);
});

describe('address rules', () => {
  it('match the API: https or localhost, no fragment, origins without a path', () => {
    expect(addressProblem(['https://a.test/cb', 'http://localhost:3000/cb'], 'redirect')).toBeNull();
    expect(addressProblem(['http://a.test/cb'], 'redirect')).toMatch(/https/);
    expect(addressProblem(['https://a.test/cb#x'], 'redirect')).toMatch(/fragment/);
    expect(addressProblem(['https://a.test'], 'origin')).toBeNull();
    expect(addressProblem(['https://a.test/app'], 'origin')).toMatch(/without a path/);
  });
});

describe('browser / mobile apps', () => {
  it('are created without a role or secret, with redirect URIs and origins', async () => {
    renderAt('/settings/api-apps');
    await userEvent.click(await screen.findByRole('button', { name: 'New app' }));
    const dialog = await screen.findByRole('dialog', { name: 'New API app' });
    await userEvent.click(within(dialog).getByRole('radio', { name: /Browser \/ mobile/ }));
    expect(within(dialog).queryByRole('combobox', { name: 'Role' })).not.toBeInTheDocument();

    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Field app');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Leads: all' }));
    const create = within(dialog).getByRole('button', { name: 'Create app' });
    // A browser app needs a redirect URI, and it must be https.
    expect(create).toBeDisabled();
    const redirects = within(dialog).getByRole('textbox', { name: /Redirect URIs/ });
    await userEvent.type(redirects, 'http://field.example.com/cb');
    expect(within(dialog).getByText(/must use https/)).toBeInTheDocument();
    expect(create).toBeDisabled();
    await userEvent.clear(redirects);
    await userEvent.type(redirects, 'https://field.example.com/cb');
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Allowed origins' }), 'https://field.example.com');
    await userEvent.click(create);

    const post = mock.calls.find((c) => c.method === 'post' && c.url === '/api-apps');
    expect(post?.body).toEqual({
      name: 'Field app', description: null, type: 'public', rateLimit: 600, scopes: ['leads:*', 'modules:read'],
      redirectUris: ['https://field.example.com/cb'], allowedOrigins: ['https://field.example.com'],
    });
    // No secret to show: straight to the app's page.
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/settings/api-apps/p1'));
    expect(screen.queryByRole('dialog', { name: /is ready/ })).not.toBeInTheDocument();
  });

  it('show sign-in settings and the people who approved them, whose access admins can revoke', async () => {
    renderAt('/settings/api-apps/p1');
    expect(await screen.findByRole('heading', { name: 'Field app', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/have no client secret/)).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Client secrets' })).not.toBeInTheDocument();
    expect(screen.getByText('https://field.example.com/cb')).toBeInTheDocument();
    expect(screen.getByText('https://field.example.com')).toBeInTheDocument();
    expect(screen.getByText(/oauth\/authorize\?response_type=code&client_id=rfc_public1/)).toBeInTheDocument();

    const table = await screen.findByRole('table', { name: 'People who approved the app' });
    expect(within(table).getByText('rae@acme.test')).toBeInTheDocument();
    await userEvent.click(within(table).getByRole('button', { name: 'Revoke access for Rae Rep' }));
    const confirm = await screen.findByRole('dialog', { name: "Revoke Rae Rep's access?" });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(mock.calls).toContainEqual({ method: 'delete', url: '/api-apps/p1/grants/g1' }));
  });
});

describe('consent page', () => {
  it('shows the app, the access in plain words, and sends the code back on Allow', async () => {
    renderAt(AUTHORIZE);
    expect(await screen.findByRole('heading', { name: 'Field app wants to access your RifCRM account' })).toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    const access = screen.getByRole('list', { name: 'Requested access' });
    expect(access).toHaveTextContent('Leads: create, view and edit');
    expect(access).toHaveTextContent("You can't delete yourself, so the app can't either.");
    // Not inside the app's navigation.
    expect(screen.queryByRole('button', { name: /notifications/i })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Allow' }));
    const post = mock.calls.find((c) => c.method === 'post' && c.url === '/oauth/authorize');
    expect(post?.body).toEqual({
      response_type: 'code', client_id: 'rfc_public1', redirect_uri: 'https://field.example.com/cb', state: 's1',
      code_challenge: 'abc', code_challenge_method: 'S256', decision: 'allow',
    });
    await waitFor(() => expect(leave.to).toEqual(['https://field.example.com/cb?code=abc&state=s1']));
  });

  it('sends the person back with access_denied on Deny', async () => {
    renderAt(AUTHORIZE);
    await userEvent.click(await screen.findByRole('button', { name: 'Deny' }));
    await waitFor(() => expect(leave.to).toEqual(['https://field.example.com/cb?error=access_denied&state=s1']));
  });

  it("doesn't ask again for access approved before", async () => {
    mock.authorize = { ...CONSENT, alreadyApproved: true };
    renderAt(AUTHORIZE);
    await waitFor(() => expect(leave.to).toEqual(['https://field.example.com/cb?code=abc&state=s1']));
    expect(screen.queryByRole('button', { name: 'Allow' })).not.toBeInTheDocument();
    expect(mock.calls.filter((c) => c.method === 'post' && c.url === '/oauth/authorize')).toHaveLength(1);
  });

  it('shows link errors on the page, and other errors with a way back to the app', async () => {
    mock.authorizeError = httpError(400, 'INVALID_REDIRECT_URI', 'The return address of Field app is not registered.');
    const { unmount } = renderAt(AUTHORIZE);
    expect(await screen.findByText('The return address of Field app is not registered.')).toBeInTheDocument();
    expect(leave.to).toEqual([]);
    unmount();

    mock.authorizeError = null;
    mock.authorize = { status: 'error', app: { name: 'Field app' }, error: 'invalid_scope', description: 'Scope not allowed for this app: roles:read', redirectTo: 'https://field.example.com/cb?error=invalid_scope&state=s1' };
    renderAt(AUTHORIZE);
    expect(await screen.findByText('Scope not allowed for this app: roles:read')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back to Field app' }));
    expect(leave.to).toEqual(['https://field.example.com/cb?error=invalid_scope&state=s1']);
  });
});

describe('connected apps', () => {
  it('lists the apps the person approved and removes one', async () => {
    mock.grants = [{ id: 'g1', app: { id: 'p1', name: 'Field app', description: null, type: 'public' }, scopes: ['leads:read'], access: [{ label: 'Leads', detail: 'view', missing: [] }], createdAt: '2026-12-13T10:00:00Z', lastUsedAt: null }];
    renderAt('/profile');
    const section = await screen.findByRole('region', { name: 'Connected apps' });
    expect(await within(section).findByText('Field app')).toBeInTheDocument();
    expect(within(section).getByText('Leads:')).toBeInTheDocument();
    await userEvent.click(within(section).getByRole('button', { name: 'Remove Field app' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Remove Field app?' })).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(mock.calls).toContainEqual({ method: 'delete', url: '/oauth/grants/g1' }));
  });

  it('says when there are none', async () => {
    renderAt('/profile');
    const section = await screen.findByRole('region', { name: 'Connected apps' });
    expect(await within(section).findByText("You haven't connected any apps.")).toBeInTheDocument();
  });
});

describe('signing in', () => {
  it('returns to the page that asked for it, such as the consent page', async () => {
    // Signed in while on /login, as just after submitting the form: the guard follows RequireAuth's "from".
    renderAt({ pathname: '/login', state: { from: AUTHORIZE } });
    expect(await screen.findByRole('heading', { name: 'Field app wants to access your RifCRM account' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/oauth/authorize');
  });
});
