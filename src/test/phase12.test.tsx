/** Phase 12: usage history and the API reference (API-15, API-16, API-17). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router';
import { App } from '../App';
import type { ApiApp, ApiUsage } from '../api/types';
import type { OpenApiDocument } from '../api/apiApps';
import { NotifierProvider } from '../components/Notifier';
import { typeLabel } from '../pages/admin/apiApps/ApiReferencePage';

const APP: ApiApp = {
  id: 'a1', orgId: 'o1', name: 'ERP sync', description: null, type: 'server', clientId: 'rfc_client123', active: true,
  scopes: ['leads:*'], redirectUris: [], allowedOrigins: [], rateLimit: 600, appUserId: 'au1', createdById: 'u1', createdBy: null,
  appUser: { id: 'au1', firstName: 'ERP sync', lastName: 'API app', status: 'ACTIVE' }, role: { id: 'r2', name: 'sales_rep', displayName: 'Sales Rep' },
  secrets: [], activeTokens: 0, grantCount: 0, lastUsedAt: '2026-12-13T09:00:00Z', createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z',
};

const days = Array.from({ length: 30 }, (_, i) => {
  const date = new Date(Date.UTC(2026, 10, 14 + i)).toISOString().slice(0, 10);
  return { date, requests: i === 29 ? 12 : i === 28 ? 4 : 0, errors: i === 29 ? 3 : 0 };
});
const USAGE: ApiUsage = {
  days, total: 16, errors: 3, errorRate: 3 / 16, lastUsedAt: '2026-12-13T09:00:00Z',
  recent: [
    { id: '2', method: 'GET', path: '/contacts', status: 403, durationMs: 4, createdAt: '2026-12-13T09:00:00Z', user: { id: 'au1', firstName: 'ERP sync', lastName: 'API app' } },
    { id: '1', method: 'POST', path: '/leads', status: 201, durationMs: 18, createdAt: '2026-12-13T08:59:00Z', user: { id: 'au1', firstName: 'ERP sync', lastName: 'API app' } },
  ],
};

const DOC: OpenApiDocument = {
  info: { title: 'RifCRM API', description: 'The REST API used by API apps.' },
  servers: [{ url: 'http://localhost:4000/api/v1' }],
  tags: [{ name: 'Users' }, { name: 'Leads' }, { name: 'Projects' }],
  paths: {
    '/users': { get: { operationId: 'getUsers', tags: ['Users'], summary: 'List users', 'x-scope': 'users:read', 'x-example-path': '/users?page=1&limit=20', parameters: [{ name: 'limit', in: 'query', required: false, description: 'Items per page', schema: { type: 'integer', maximum: 100, default: 20 } }], responses: { '200': { description: 'Success', content: { 'application/json': { schema: { type: 'object' }, example: { data: [{ id: 'u1', firstName: 'Ada' }] } } } } } } },
    '/leads': {
      get: { operationId: 'getLeads', tags: ['Leads'], summary: 'List leads', 'x-scope': 'leads:read', 'x-record-operation': 'list', 'x-module': 'leads', 'x-example-path': '/leads?page=1', responses: { '200': { description: 'Success', content: { 'application/json': { schema: { $ref: '#/components/schemas/Record_leads' } } } } } },
      post: {
        operationId: 'postLeads', tags: ['Leads'], summary: 'Create a lead', 'x-scope': 'leads:create', 'x-record-operation': 'create', 'x-module': 'leads', 'x-example-path': '/leads',
        requestBody: { content: { 'application/json': { schema: { type: 'object', required: ['lastName'], properties: { lastName: { type: 'string', maxLength: 255, description: 'Last Name' }, status: { type: ['string', 'null'], enum: ['New', 'Contacted'], description: 'Status' } } }, example: { lastName: 'Lovelace', status: 'New' } } } },
        responses: { '201': { description: 'Success', content: { 'application/json': { schema: { type: 'object' }, example: { id: 'r1', module: 'leads', title: 'Lovelace' } } } }, '403': { description: '`INSUFFICIENT_SCOPE`' } },
      },
    },
    '/projects': {
      post: {
        operationId: 'postProjects', tags: ['Projects'], summary: 'Create a project', 'x-scope': 'projects:create', 'x-record-operation': 'create', 'x-module': 'projects', 'x-example-path': '/projects',
        requestBody: { content: { 'application/json': { schema: { type: 'object', required: ['budget'], properties: { budget: { type: 'number', description: 'Budget' } } }, example: { budget: 12500 } } } },
        responses: { '201': { description: 'Success', content: { 'application/json': { schema: { type: 'object' }, example: { id: 'r2', module: 'projects' } } } } },
      },
    },
  },
  components: { schemas: { Record_leads: { type: 'object' } }, securitySchemes: { oauth2: { flows: { authorizationCode: { authorizationUrl: 'http://localhost:5173/oauth/authorize' } } } } },
};

const mock = vi.hoisted(() => ({ usage: null as unknown }));
vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        if (url === '/notifications/unread-count') return { data: { count: 0 } };
        if (url === '/modules') return { data: { data: [] } };
        if (url === '/api-apps') return { data: { data: [APP] } };
        if (url === '/api-apps/scopes') return { data: { data: [] } };
        if (url === '/api-apps/a1') return { data: APP };
        if (url === '/api-apps/a1/usage') return { data: mock.usage };
        if (url === '/openapi.json') return { data: DOC };
        if (url === '/organization') return { data: { id: 'o1', name: 'Acme', apiEnabled: true } };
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
    can: (p: string) => ['api_apps:read', 'api_apps:update', 'audit_logs:read'].includes(p),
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

beforeEach(() => {
  mock.usage = USAGE;
});

describe('usage history', () => {
  it('shows totals, requests per day as a chart or a table, and the last calls', async () => {
    renderAt('/settings/api-apps/a1');
    const card = (await screen.findByRole('heading', { name: 'Usage' })).closest('.MuiCard-root') as HTMLElement;
    await within(card).findByText('16');
    expect(within(card).getByText('18.8%')).toBeInTheDocument();
    expect(within(card).getByRole('img', { name: 'Requests per day over the last 30 days' })).toBeInTheDocument();
    expect(within(card).getByRole('list', { name: 'Legend' })).toHaveTextContent('Successful');

    await userEvent.click(within(card).getByRole('button', { name: 'Table' }));
    const perDay = within(card).getByRole('table', { name: 'Requests per day' });
    // Newest day first: 12 requests, 3 errors, 25%.
    const firstRow = within(perDay).getAllByRole('row')[1]!;
    expect(firstRow).toHaveTextContent('12');
    expect(firstRow).toHaveTextContent('25%');

    const calls = within(card).getByRole('table', { name: 'Last calls' });
    expect(within(calls).getAllByRole('row')[1]).toHaveTextContent('GET /contacts');
    expect(within(calls).getByText('403')).toBeInTheDocument();
  });

  it('says when there were no calls', async () => {
    mock.usage = { ...USAGE, days: days.map((d) => ({ ...d, requests: 0, errors: 0 })), total: 0, errors: 0, errorRate: null, recent: [] };
    renderAt('/settings/api-apps/a1');
    expect(await screen.findByText('No calls in the last 30 days.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Table' })).not.toBeInTheDocument();
  });
});

describe('API reference', () => {
  it('is linked from the API apps page', async () => {
    renderAt('/settings/api-apps');
    expect(await screen.findByRole('link', { name: 'API reference' })).toHaveAttribute('href', '/settings/api-apps/reference');
  });

  it('groups record endpoints of every module into one section, with a module picker', async () => {
    renderAt('/settings/api-apps/reference');
    expect(await screen.findByRole('heading', { name: 'API reference', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText('http://localhost:4000/api/v1')).toBeInTheDocument();
    // No section per module: one Records section with generic paths.
    expect(screen.queryByRole('region', { name: 'Leads' })).not.toBeInTheDocument();
    const records = screen.getByRole('region', { name: 'Records' });
    expect(within(records).getAllByText('/{module}')).toHaveLength(2);
    expect(within(records).getByText('List records')).toBeInTheDocument();

    await userEvent.click(within(records).getByRole('button', { name: /Create a record/ }));
    const body = await within(records).findByRole('table', { name: 'Request body of Create a lead' });
    expect(within(body).getByText('lastName')).toBeInTheDocument();
    expect(within(body).getByLabelText('required')).toBeInTheDocument();
    expect(within(body).getByText('one of New, Contacted')).toBeInTheDocument();
    expect(within(records).getByText('leads:create')).toBeInTheDocument();
    // `code` spans in descriptions render as code.
    expect(within(records).getByText('INSUFFICIENT_SCOPE').tagName).toBe('CODE');
    // A JSON example of the request and the response.
    expect(within(records).getByLabelText('Example request of Create a lead')).toHaveTextContent('POST http://localhost:4000/api/v1/leads');
    expect(within(records).getByLabelText('Example request of Create a lead')).toHaveTextContent('"lastName": "Lovelace"');
    expect(within(records).getByLabelText('Example response of Create a lead')).toHaveTextContent('"module": "leads"');
    expect(within(records).getByRole('button', { name: 'Copy as curl' })).toBeInTheDocument();

    // Another module: its fields and examples; only what can be done with it.
    await userEvent.click(within(records).getByRole('combobox', { name: 'Module' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Projects' }));
    expect(screen.getByTestId('location')).toHaveTextContent('module=projects');
    expect(within(records).queryByText('List records')).not.toBeInTheDocument();
    await userEvent.click(within(records).getByRole('button', { name: /Create a record/ }));
    expect(await within(records).findByLabelText('Example request of Create a project')).toHaveTextContent('"budget": 12500');
  });

  it('shows the other sections with examples, and searches across all of them', async () => {
    renderAt('/settings/api-apps/reference');
    const users = await screen.findByRole('region', { name: 'Users' });
    await userEvent.click(within(users).getByRole('button', { name: /List users/ }));
    expect(await within(users).findByLabelText('Example request of List users')).toHaveTextContent('GET http://localhost:4000/api/v1/users?page=1&limit=20');
    expect(within(users).getByLabelText('Example response of List users')).toHaveTextContent('"firstName": "Ada"');

    await userEvent.type(screen.getByRole('textbox', { name: 'Search endpoints' }), 'users');
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Records' })).not.toBeInTheDocument());
    expect(screen.getByRole('region', { name: 'Users' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('q=users');
  });

  it('describes types in a few words', () => {
    expect(typeLabel({ type: 'string', format: 'uuid' })).toBe('string (uuid)');
    expect(typeLabel({ type: ['integer', 'null'] })).toBe('integer, or null');
    expect(typeLabel({ type: 'array', items: { type: 'string' } })).toBe('array of string');
    expect(typeLabel({ $ref: '#/components/schemas/Record_leads' })).toBe('Record: leads');
    expect(typeLabel({ anyOf: [{ $ref: '#/components/schemas/UserRef' }, { type: 'null' }] })).toBe('UserRef, or null');
  });
});
