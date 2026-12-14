/** Phase 13: webhooks (API-20) and standalone webhooks (API-21). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router';
import { App } from '../App';
import type { ApiApp, FieldDef, ModuleDef, Webhook, WebhookDelivery } from '../api/types';
import { NotifierProvider } from '../components/Notifier';
import { headerNameProblem, webhookUrlProblem } from '../pages/admin/webhooks/helpers';

const field = (name: string, label: string, type: FieldDef['type'], options: FieldDef['options'] = {}): FieldDef => ({
  id: `f-${name}`, name, label, type, isSystem: true, required: false, isUnique: false, readOnly: false, showInList: true, section: 'Main', position: 0, helpText: null, defaultValue: null, options,
});
const module = (name: string, displayName: string, singularName: string, fields: FieldDef[]): ModuleDef => ({
  id: `m-${name}`, name, displayName, singularName, description: null, icon: 'x', isSystem: true, isEnabled: true, titleFields: ['lastName'], position: 0, version: 1,
  createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z', fields, sections: [],
});
const MODULES = [
  module('leads', 'Leads', 'Lead', [
    field('lastName', 'Last Name', 'text'),
    field('email', 'Email', 'email'),
    field('status', 'Lead Status', 'picklist', { values: ['New', 'Qualified'] } as FieldDef['options']),
  ]),
  module('contacts', 'Contacts', 'Contact', [field('lastName', 'Last Name', 'text')]),
];

const APP: ApiApp = {
  id: 'a1', orgId: 'o1', name: 'ERP sync', description: null, type: 'server', clientId: 'rfc_client123', active: true,
  scopes: ['*'], redirectUris: [], allowedOrigins: [], rateLimit: 600, appUserId: 'au1', createdById: 'u1', createdBy: null,
  appUser: { id: 'au1', firstName: 'ERP sync', lastName: 'API app', status: 'ACTIVE' }, role: { id: 'r1', name: 'admin', displayName: 'Admin' },
  secrets: [], activeTokens: 0, grantCount: 0, lastUsedAt: null, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z',
};
const APP_HOOK: Webhook = {
  id: 'w1', name: 'ERP inbox', appId: 'a1', app: { id: 'a1', name: 'ERP sync', active: true }, url: 'https://erp.example.com/rifcrm', description: null, active: true,
  events: ['created', 'updated'], modules: ['leads', 'contacts'], criteria: [], payload: 'event', params: [], headerNames: [],
  secretHint: 'Ab12', createdAt: '2026-12-10T10:00:00Z', updatedAt: '2026-12-10T10:00:00Z',
  lastDelivery: { status: 'failed', responseStatus: 500, error: 'HTTP 500', lastAttemptAt: '2026-12-13T09:00:00Z' }, failedLast24h: 2,
};
const ZAP: Webhook = {
  ...APP_HOOK, id: 'w2', name: 'Qualified leads to Zapier', appId: null, app: null, url: 'https://hooks.zapier.com/abc', modules: ['leads'], events: ['updated'],
  criteria: [{ field: 'status', op: 'eq', value: 'Qualified' }], payload: 'custom',
  params: [{ key: 'email', kind: 'field', value: 'email' }, { key: 'summary', kind: 'text', value: '{{lastName}} is qualified' }],
  headerNames: ['Authorization'], lastDelivery: { status: 'pending', responseStatus: 503, error: 'HTTP 503', lastAttemptAt: '2026-12-13T09:00:00Z' }, failedLast24h: 0,
};
const BODY = JSON.stringify({ email: 'ada@example.com', summary: 'Lovelace is qualified' });
const DELIVERIES: WebhookDelivery[] = [
  { id: 'd1', eventId: 'e1', eventType: 'record.updated', module: 'leads', recordId: 'r1', body: BODY, status: 'failed', attempts: 7, nextAttemptAt: null, lastAttemptAt: '2026-12-13T09:00:00Z', responseStatus: 500, error: 'HTTP 500', durationMs: 20, deliveredAt: null, createdAt: '2026-12-12T09:00:00Z' },
  { id: 'd2', eventId: 'e2', eventType: 'record.updated', module: 'leads', recordId: 'r1', body: BODY, status: 'delivered', attempts: 1, nextAttemptAt: null, lastAttemptAt: '2026-12-13T09:05:00Z', responseStatus: 200, error: null, durationMs: 35, deliveredAt: '2026-12-13T09:05:00Z', createdAt: '2026-12-13T09:05:00Z' },
];

const mock = vi.hoisted(() => ({
  hooks: [] as unknown[],
  calls: [] as { method: string; url: string; body?: unknown; params?: unknown }[],
}));
vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  const page = (data: unknown[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: 1 } });
  return {
    ...actual,
    api: {
      get: async (url: string, config?: { params?: Record<string, unknown> }) => {
        mock.calls.push({ method: 'get', url, params: config?.params });
        if (url === '/notifications/unread-count') return { data: { count: 0 } };
        if (url === '/modules') return { data: { data: MODULES } };
        if (url === '/api-apps') return { data: { data: [APP] } };
        if (url === '/api-apps/scopes') return { data: { data: [] } };
        if (url === '/api-apps/a1') return { data: APP };
        if (url === '/api-apps/a1/usage') return { data: { days: [], total: 0, errors: 0, errorRate: null, lastUsedAt: null, recent: [] } };
        if (url === '/webhooks') {
          const appId = config?.params?.appId;
          return { data: { data: (mock.hooks as Webhook[]).filter((h) => !appId || h.appId === appId) } };
        }
        if (url === '/webhooks/w2/deliveries') return { data: { webhook: ZAP, ...page(DELIVERIES) } };
        const one = (mock.hooks as Webhook[]).find((h) => url === `/webhooks/${h.id}`);
        if (one) return { data: one };
        return { data: page([]) };
      },
      post: async (url: string, body?: unknown) => {
        mock.calls.push({ method: 'post', url, body });
        if (url === '/webhooks') return { data: { ...ZAP, ...(body as object), id: 'w9', secret: 'rfw_shownonce' } };
        if (url.endsWith('/rotate-secret')) return { data: { ...ZAP, secret: 'rfw_rotated' } };
        if (url.endsWith('/resend')) return { data: { ...DELIVERIES[0], status: 'pending', attempts: 0 } };
        return { data: {} };
      },
      patch: async (url: string, body?: unknown) => {
        mock.calls.push({ method: 'patch', url, body });
        return { data: { ...ZAP, ...(body as object) } };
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
    user: { id: 'u1', firstName: 'Mo', lastName: 'Test', email: 'mo@acme.test', roles: [] },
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

const ALL = ['webhooks:read', 'webhooks:create', 'webhooks:update', 'webhooks:delete', 'api_apps:read', 'api_apps:update'];
beforeEach(() => {
  mock.hooks = [APP_HOOK, ZAP];
  mock.calls = [];
  auth.permissions = new Set(ALL);
});

describe('rules shared with the API', () => {
  it('checks URLs and header names', () => {
    expect(webhookUrlProblem('https://erp.example.com/hooks')).toBeNull();
    expect(webhookUrlProblem('http://localhost:3000/hooks')).toBeNull();
    expect(webhookUrlProblem('http://erp.example.com/hooks')).toMatch(/https/);
    expect(webhookUrlProblem('not a url')).toMatch(/full address/);
    expect(headerNameProblem('Authorization')).toBeNull();
    expect(headerNameProblem('Content-Type')).toMatch(/sets this header/);
    expect(headerNameProblem('RifCRM-Event-Id')).toMatch(/sets this header/);
    expect(headerNameProblem('bad name')).toMatch(/letters/);
  });
});

describe('Webhooks page', () => {
  it('lists general and app webhooks', async () => {
    renderAt('/settings/webhooks');
    const table = await screen.findByRole('table', { name: 'Webhooks' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByRole('link', { name: 'ERP inbox' })).toHaveAttribute('href', '/settings/webhooks/w1');
    expect(within(rows[0]!).getByText('App: ERP sync')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('Leads, Contacts: created, updated')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('2 failed in 24 h')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('General')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('2 custom parameters · 1 criterion')).toBeInTheDocument();
    expect(within(rows[1]!).getByText(/Last: failed, retrying \(503\)/)).toBeInTheDocument();
  });

  it('is a card in Settings', async () => {
    renderAt('/settings');
    expect(await screen.findByRole('link', { name: /Webhooks/ })).toBeInTheDocument();
  });

  it('is hidden on the app page without webhooks:read', async () => {
    auth.permissions = new Set(['api_apps:read']);
    renderAt('/settings/api-apps/a1');
    expect(await screen.findByRole('heading', { name: 'ERP sync', level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Webhooks' })).not.toBeInTheDocument();
  });

  it("lists an app's webhooks on its page, with a link to add one for the app", async () => {
    renderAt('/settings/api-apps/a1');
    const card = (await screen.findByRole('heading', { name: 'Webhooks' })).closest('.MuiCard-root') as HTMLElement;
    expect(await within(card).findByRole('link', { name: 'ERP inbox' })).toHaveAttribute('href', '/settings/webhooks/w1');
    expect(within(card).queryByText('Qualified leads to Zapier')).not.toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'New webhook' })).toHaveAttribute('href', '/settings/webhooks/new?appId=a1');
  });
});

describe('webhook editor', () => {
  it('creates a general webhook with custom parameters and a header, then shows the secret once', async () => {
    renderAt('/settings/webhooks/new');
    await userEvent.type(await screen.findByRole('textbox', { name: 'Name' }), 'To Zapier');
    await userEvent.type(screen.getByRole('textbox', { name: 'URL' }), 'https://hooks.zapier.com/abc');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Record deleted' }));

    // Custom parameters need exactly one module.
    expect(screen.getByRole('radio', { name: /Custom parameters/ })).toBeDisabled();
    await userEvent.click(screen.getByRole('combobox', { name: 'Choose modules' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Leads' }));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('radio', { name: /Custom parameters/ }));

    await userEvent.click(screen.getByRole('button', { name: 'Add parameter' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Parameter 1 key' }), 'email');
    await userEvent.click(screen.getByRole('combobox', { name: 'Parameter 1 field' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Email' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add parameter' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Parameter 2 key' }), 'summary');
    await userEvent.click(screen.getAllByRole('combobox', { name: 'Value from' })[1]!);
    await userEvent.click(await screen.findByRole('option', { name: 'Text' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Parameter 2 text' }), 'New: ');
    await userEvent.click(screen.getByRole('button', { name: 'Insert a field into parameter 2' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Last Name' }));
    expect(screen.getByLabelText('Body preview')).toHaveTextContent('"email": "<Email>"');
    expect(screen.getByLabelText('Body preview')).toHaveTextContent('"summary": "New: {{lastName}}"');

    await userEvent.click(screen.getByRole('button', { name: 'Add header' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Header 1 name' }), 'Authorization');
    await userEvent.type(screen.getByRole('textbox', { name: 'Header 1 value' }), 'Bearer zap');
    await userEvent.click(screen.getByRole('button', { name: 'Create webhook' }));

    await waitFor(() => expect(mock.calls.find((c) => c.method === 'post' && c.url === '/webhooks')?.body).toEqual({
      name: 'To Zapier', appId: null, url: 'https://hooks.zapier.com/abc', description: null, active: true, events: ['created', 'updated'], modules: ['leads'], criteria: [],
      payload: 'custom', params: [{ key: 'email', kind: 'field', value: 'email' }, { key: 'summary', kind: 'text', value: 'New: {{lastName}}' }],
      headers: [{ name: 'Authorization', value: 'Bearer zap' }],
    }));
    const secret = await screen.findByRole('dialog', { name: /is ready/ });
    expect(within(secret).getByText('rfw_shownonce')).toBeInTheDocument();
  });

  it('lists what is missing instead of saving', async () => {
    renderAt('/settings/webhooks/new');
    await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.click(screen.getByRole('button', { name: 'Create webhook' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Name the webhook');
    expect(alert).toHaveTextContent('Enter the address that receives the events');
    expect(alert).toHaveTextContent('Choose modules, or all modules');
    expect(mock.calls.some((c) => c.method === 'post')).toBe(false);
  });

  it('starts as a webhook of the app when opened from its page', async () => {
    renderAt('/settings/webhooks/new?appId=a1');
    expect(await screen.findByRole('radio', { name: /Webhook of an API app/ })).toBeChecked();
    expect(await screen.findByRole('combobox', { name: 'App' })).toHaveTextContent('ERP sync');
  });

  it('edits a webhook, keeping hidden header values unless replaced', async () => {
    renderAt('/settings/webhooks/w2/edit');
    expect(await screen.findByRole('textbox', { name: 'Name' })).toHaveValue('Qualified leads to Zapier');
    expect(screen.getByText('General webhook')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Parameter 2 text' })).toHaveValue('{{lastName}} is qualified');
    expect(screen.getByRole('textbox', { name: 'Header 1 name' })).toHaveValue('Authorization');
    expect(screen.getByRole('textbox', { name: 'Header 1 value' })).toHaveAttribute('placeholder', 'Unchanged');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mock.calls.find((c) => c.method === 'patch')).toMatchObject({
      url: '/webhooks/w2',
      body: { criteria: [{ field: 'status', op: 'eq', value: 'Qualified' }], headers: [{ name: 'Authorization', value: null }] },
    }));
    expect((mock.calls.find((c) => c.method === 'patch')!.body as Record<string, unknown>).appId).toBeUndefined();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/settings\/webhooks\/w2$/));
  });
});

describe('webhook page', () => {
  it('shows the settings in words and the delivery log, with resend and a status filter', async () => {
    renderAt('/settings/webhooks/w2');
    expect(await screen.findByRole('heading', { name: 'Qualified leads to Zapier', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText('Leads: updated')).toBeInTheDocument();
    expect(screen.getByText(/Lead Status is/)).toBeInTheDocument();
    expect(screen.getByText('Authorization')).toBeInTheDocument();

    const table = await screen.findByRole('table', { name: 'Deliveries' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(within(rows[1]!).queryByRole('button', { name: 'Resend' })).not.toBeInTheDocument();
    await userEvent.click(within(rows[0]!).getByRole('button', { name: 'View' }));
    const dialog = await screen.findByRole('dialog', { name: 'record.updated' });
    expect(within(dialog).getByLabelText('Body sent')).toHaveTextContent('"summary": "Lovelace is qualified"');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await userEvent.click(within(within(screen.getByRole('table', { name: 'Deliveries' })).getAllByRole('row')[1]!).getByRole('button', { name: 'Resend' }));
    await waitFor(() => expect(mock.calls).toContainEqual({ method: 'post', url: '/webhooks/w2/deliveries/d1/resend', body: undefined }));

    await userEvent.click(screen.getByRole('combobox', { name: 'Status' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Failed' }));
    expect(screen.getByTestId('location')).toHaveTextContent('status=failed');
  });

  it('sends test events, replaces the secret and deletes from the menu', async () => {
    renderAt('/settings/webhooks/w2');
    const more = await screen.findByRole('button', { name: 'More actions' });
    await userEvent.click(more);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Send test event' }));
    await waitFor(() => expect(mock.calls).toContainEqual({ method: 'post', url: '/webhooks/w2/test', body: undefined }));

    await userEvent.click(more);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Replace signing secret' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Replace the signing secret?' })).getByRole('button', { name: 'Replace' }));
    expect(await screen.findByText('rfw_rotated')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: "I've copied the secret" }));

    await userEvent.click(more);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this webhook?' })).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(mock.calls).toContainEqual({ method: 'delete', url: '/webhooks/w2' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/settings\/webhooks$/));
  });

  it('is read-only with webhooks:read alone', async () => {
    auth.permissions = new Set(['webhooks:read']);
    renderAt('/settings/webhooks/w2');
    expect(await screen.findByRole('heading', { name: 'Qualified leads to Zapier', level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
    await screen.findByRole('table', { name: 'Deliveries' });
    expect(screen.queryByRole('button', { name: 'Resend' })).not.toBeInTheDocument();
  });
});
