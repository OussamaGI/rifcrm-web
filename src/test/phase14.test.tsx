/** Phase 14: the client SDKs in the web app (SDK-9): quick start code and the SDK section of the API reference. */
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

describe('quick start', () => {
  it('shows curl by default, and Node.js code with the server app filled in', async () => {
    renderAt('/settings/api-apps/a1');
    const card = await quickStart();
    expect(within(card).getByLabelText('Quick start (curl)')).toHaveTextContent('grant_type=client_credentials');
    await waitFor(() => expect(within(card).getByLabelText('Quick start (curl)')).toHaveTextContent('http://localhost:4000/api/v1/oauth/token'));
    await userEvent.click(within(card).getByRole('button', { name: 'Node.js SDK' }));
    const code = within(card).getByLabelText('Quick start (Node.js)');
    expect(code).toHaveTextContent("import { RifCRM } from '@rifcrm/sdk';");
    // The API's own address, from the OpenAPI document, as on the reference page.
    expect(code).toHaveTextContent("baseUrl: 'http://localhost:4000'");
    expect(code).toHaveTextContent("clientId: 'rfc_server123'");
    expect(code).toHaveTextContent('clientSecret: process.env.RIFCRM_CLIENT_SECRET');
    expect(code).not.toHaveTextContent('createPkce');
    expect(within(card).getByRole('link', { name: 'Client SDKs' })).toHaveAttribute('href', '/settings/api-apps/reference');
    expect(within(card).getByRole('button', { name: 'Copy' })).toBeInTheDocument();
  });

  it('shows the sign-in flow without a secret for browser / mobile apps', async () => {
    renderAt('/settings/api-apps/a2');
    const card = await quickStart();
    await userEvent.click(within(card).getByRole('button', { name: 'Node.js SDK' }));
    const code = within(card).getByLabelText('Quick start (Node.js)');
    expect(code).toHaveTextContent("import { RifCRM, authorizeUrl, createPkce } from '@rifcrm/sdk';");
    expect(code).toHaveTextContent("redirectUri: 'https://field.example.com/callback'");
    expect(code).toHaveTextContent("authorizationEndpoint: 'http://localhost:3000/oauth/authorize'".replace('http://localhost:3000', window.location.origin));
    expect(code).toHaveTextContent('RifCRM.fromAuthorizationCode');
    expect(code).not.toHaveTextContent('clientSecret');
    expect(code).not.toHaveTextContent('new RifCRM(');
  });
});

describe('API reference', () => {
  it('lists the SDKs with their status, and a Node.js example', async () => {
    renderAt('/settings/api-apps/reference');
    const table = await screen.findByRole('table', { name: 'Client SDKs' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((r) => [within(r).getAllByRole('cell')[0]!.textContent, within(r).getAllByRole('cell')[3]!.textContent])).toEqual([
      ['Node.js', 'Available'],
      ['Python', 'Available'],
      ['PHP', 'Coming'],
      ['Java', 'Coming'],
    ]);
    expect(screen.getByLabelText('Node.js example')).toHaveTextContent("crm.records('leads').list(");
  });
});
