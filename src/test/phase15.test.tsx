/** Phase 15: the Python SDK in the web app (SDK-9): its quick start code and its example on the API reference. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import type { ApiApp } from '../api/types';
import type { OpenApiDocument } from '../api/apiApps';
import { NotifierProvider } from '../components/Notifier';

const SERVER: ApiApp = {
  id: 'a1', orgId: 'o1', name: 'ERP sync', description: null, type: 'server', clientId: 'rfc_server123', active: true,
  scopes: ['leads:*'], redirectUris: [], allowedOrigins: [], rateLimit: 600, appUserId: 'au1', createdById: 'u1', createdBy: null,
  appUser: { id: 'au1', firstName: 'ERP sync', lastName: 'API app', status: 'ACTIVE' }, role: { id: 'r2', name: 'sales_rep', displayName: 'Sales Rep' },
  secrets: [], activeTokens: 0, grantCount: 0, lastUsedAt: null, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z',
};
const PUBLIC: ApiApp = {
  ...SERVER, id: 'a2', name: 'Field app', type: 'public', clientId: 'rfc_public456', appUserId: null, appUser: null, role: null,
  redirectUris: ['https://field.example.com/callback'], allowedOrigins: ['https://field.example.com'],
};
const DOC: OpenApiDocument = {
  info: { title: 'RifCRM API', description: 'The REST API used by API apps.' },
  servers: [{ url: 'http://localhost:4000/api/v1' }],
  tags: [{ name: 'Users' }],
  paths: {},
  components: { schemas: {}, securitySchemes: { oauth2: { flows: { authorizationCode: { authorizationUrl: 'http://localhost:5173/oauth/authorize' } } } } },
};

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        if (url === '/notifications/unread-count') return { data: { count: 0 } };
        if (url === '/modules') return { data: { data: [] } };
        if (url === '/api-apps/scopes') return { data: { data: [] } };
        if (url === '/api-apps/a1') return { data: SERVER };
        if (url === '/api-apps/a2') return { data: PUBLIC };
        if (url.endsWith('/usage')) return { data: { days: [], total: 0, errors: 0, errorRate: null, lastUsedAt: null, recent: [] } };
        if (url === '/openapi.json') return { data: DOC };
        return { data: { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } } };
      },
      post: async () => ({ data: {} }),
      patch: async () => ({ data: {} }),
      delete: async () => ({ data: {} }),
    },
  };
});
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', firstName: 'Mo', lastName: 'Test', email: 'mo@acme.test', roles: [] },
    initializing: false,
    can: (p: string) => ['api_apps:read', 'api_apps:update'].includes(p),
    logout: async () => {},
  }),
}));

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

const quickStart = async () => (await screen.findByRole('heading', { name: 'Quick start' })).closest('.MuiCard-root') as HTMLElement;

describe('Python quick start', () => {
  it('shows Python code with the server app filled in', async () => {
    renderAt('/settings/api-apps/a1');
    const card = await quickStart();
    await waitFor(() => expect(within(card).getByLabelText('Quick start (curl)')).toHaveTextContent('http://localhost:4000/api/v1/oauth/token'));
    await userEvent.click(within(card).getByRole('button', { name: 'Python SDK' }));
    const code = within(card).getByLabelText('Quick start (Python)');
    expect(code).toHaveTextContent('pip install ./rifcrm-0.1.0-py3-none-any.whl');
    expect(code).toHaveTextContent('from rifcrm import RifCRM');
    expect(code).toHaveTextContent('"http://localhost:4000"');
    expect(code).toHaveTextContent('client_id="rfc_server123"');
    expect(code).toHaveTextContent('client_secret=os.environ["RIFCRM_CLIENT_SECRET"]');
    expect(code).toHaveTextContent('crm.records("leads").list(filters={"status": "New"}, limit=20)');
    expect(code).not.toHaveTextContent('create_pkce');
    expect(within(card).getByText(/PHP and Java SDKs are coming/)).toBeInTheDocument();
  });

  it('shows the sign-in flow without a secret for browser / mobile apps', async () => {
    renderAt('/settings/api-apps/a2');
    const card = await quickStart();
    await userEvent.click(within(card).getByRole('button', { name: 'Python SDK' }));
    const code = within(card).getByLabelText('Quick start (Python)');
    expect(code).toHaveTextContent('from rifcrm import RifCRM, authorize_url, create_pkce');
    expect(code).toHaveTextContent('redirect_uri="https://field.example.com/callback"');
    expect(code).toHaveTextContent(`authorization_endpoint="${window.location.origin}/oauth/authorize"`);
    expect(code).toHaveTextContent('RifCRM.from_authorization_code(');
    expect(code).not.toHaveTextContent('client_secret');
    expect(code).not.toHaveTextContent('crm = RifCRM(');
  });
});

describe('API reference', () => {
  it('switches the SDK example between Node.js and Python', async () => {
    renderAt('/settings/api-apps/reference');
    expect(await screen.findByLabelText('Node.js example')).toHaveTextContent("crm.records('leads').list(");
    await userEvent.click(screen.getByRole('button', { name: 'Python' }));
    const code = screen.getByLabelText('Python example');
    expect(code).toHaveTextContent('from rifcrm import RifCRM, ValidationError');
    expect(code).toHaveTextContent('RifCRM("http://localhost:4000"');
    expect(code).toHaveTextContent('except ValidationError as err:');
  });
});
