/** Phase 5: filter by field (UX-19), list views (UX-18) and layouts on forms (UX-17). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { ListView, ModuleDef } from '../api/types';
import { NotifierProvider } from '../components/Notifier';
import { ModulePage } from '../crm/ModulePage';
import { describeFilter, draftToFilter, filtersFromParams } from '../crm/filters';
import modules from './fixtures/modules.json';
import leads from './fixtures/leads.json';

const leadsModule = modules.data[0] as unknown as ModuleDef;
const requests: { method: string; url: string; body?: unknown; params?: Record<string, unknown> }[] = [];
const state = vi.hoisted(() => ({ sections: null as null | { name: string; fields: string[] }[] }));

const view = (over: Partial<ListView>): ListView => ({
  id: 'v1',
  module: 'leads',
  name: 'Hot leads',
  description: null,
  columns: ['company', 'status'],
  filters: [{ field: 'status', op: 'eq', value: 'New' }],
  sort: null,
  visibility: 'private',
  roleIds: [],
  owner: { id: 'u1', firstName: 'Amina', lastName: 'Admin' },
  isOwner: true,
  canEdit: true,
  canDelete: true,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  ...over,
});
const VIEWS = [view({}), view({ id: 'v2', name: 'Team pipeline', isOwner: false, canEdit: false, canDelete: false, owner: { id: 'u2', firstName: 'Mo', lastName: 'Manager' }, visibility: 'org' })];

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  const respond = (url: string) => {
    if (url === '/modules') return state.sections ? { ...modules, data: modules.data.map((m, i) => (i === 0 ? { ...m, sections: state.sections } : m)) } : modules;
    if (url === '/leads') return leads;
    if (url === '/views') return { data: VIEWS };
    return { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } };
  };
  return {
    ...actual,
    api: {
      get: async (url: string, config?: { params?: Record<string, unknown> }) => {
        requests.push({ method: 'get', url, params: config?.params });
        return { data: respond(url) };
      },
      post: async (url: string, body: Record<string, unknown>) => {
        requests.push({ method: 'post', url, body });
        if (url !== '/views') return { data: body };
        const created = view({ id: 'v3', ...body });
        VIEWS.push(created);
        return { data: created };
      },
      patch: async (url: string, body: unknown) => {
        requests.push({ method: 'patch', url, body });
        return { data: body };
      },
      delete: async () => ({ data: { deleted: true } }),
    },
  };
});

const auth = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth.value }));
auth.value = { user: { id: 'u1', firstName: 'Amina', lastName: 'Admin', email: 'admin@demo.local' }, can: () => true };

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/:module" element={<ModulePage />} />
          </Routes>
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

const lastListParams = () => [...requests].reverse().find((r) => r.url === '/leads')?.params ?? {};

beforeEach(() => {
  requests.length = 0;
  state.sections = null;
  localStorage.clear();
});

describe('filters', () => {
  it('reads filters from the URL and describes them in words', () => {
    const params = new URLSearchParams('status=New,Contacted&annualRevenue[gte]=1000&company[empty]=false&ownerId=me&view=v1&page=2&nope=1');
    const filters = filtersFromParams(leadsModule, params);
    expect(filters).toEqual([
      { field: 'status', op: 'eq', value: 'New,Contacted' },
      { field: 'annualRevenue', op: 'gte', value: '1000' },
      { field: 'company', op: 'empty', value: 'false' },
      { field: 'ownerId', op: 'eq', value: 'me' },
    ]);
    expect(filters.map((f) => describeFilter(leadsModule, f))).toEqual([
      'Lead Status is any of New, Contacted',
      'Annual Revenue is at least 1,000',
      'Company Name is not empty',
      'Owner is me',
    ]);
  });

  it('turns complete drafts into filters', () => {
    expect(draftToFilter(leadsModule, { field: 'company', op: 'contains', value: '' })).toBeNull();
    expect(draftToFilter(leadsModule, { field: 'annualRevenue', op: 'gt', value: 'abc' })).toBeNull();
    expect(draftToFilter(leadsModule, { field: 'company', op: 'empty', value: '' })).toEqual({ field: 'company', op: 'empty', value: 'true' });
    expect(draftToFilter(leadsModule, { field: 'company', op: 'contains', value: ' acme ' })).toEqual({ field: 'company', op: 'contains', value: 'acme' });
  });
});

describe('list views and filter by field', () => {
  it('shows a view with its columns and criteria, and adds a field filter on top', async () => {
    const user = userEvent.setup();
    renderAt('/leads?view=v1');
    const table = await screen.findByRole('table', { name: 'Leads' });
    await waitFor(() => expect(lastListParams()).toMatchObject({ view: 'v1' }));
    const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent);
    expect(headers).toContain('Company Name');
    expect(headers).toContain('Lead Status');
    expect(headers).not.toContain('Owner');
    expect(screen.getByText('Lead Status is any of New')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add filter' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add filter' });
    await user.click(within(dialog).getByRole('combobox', { name: 'Field' }));
    await user.click(await screen.findByRole('option', { name: 'Company Name' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Filter value' }), 'acme');
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }));

    await waitFor(() => expect(lastListParams()).toMatchObject({ view: 'v1', 'company[contains]': 'acme' }));
    expect(screen.getByRole('button', { name: 'Filter: Company Name contains “acme”. Press to edit' })).toBeInTheDocument();
  });

  it('lists my views and shared views, and saves the current list as a new view', async () => {
    const user = userEvent.setup();
    renderAt('/leads?status=Qualified');
    await screen.findByRole('table', { name: 'Leads' });
    await user.click(screen.getByRole('combobox', { name: 'View' }));
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getByText('My views')).toBeInTheDocument();
    expect(within(listbox).getByText('Shared with me')).toBeInTheDocument();
    expect(within(listbox).getByText('by Mo Manager')).toBeInTheDocument();
    await user.click(within(listbox).getByRole('option', { name: 'New view…' }));
    const dialog = await screen.findByRole('dialog', { name: 'New list view' });
    await user.type(within(dialog).getByRole('textbox', { name: 'View name' }), 'Qualified leads');
    await user.click(within(dialog).getByRole('button', { name: 'Create view' }));

    await waitFor(() => expect(requests.find((r) => r.method === 'post' && r.url === '/views')).toBeTruthy());
    const body = requests.find((r) => r.url === '/views' && r.method === 'post')!.body as Record<string, unknown>;
    expect(body).toMatchObject({ module: 'leads', name: 'Qualified leads', visibility: 'private', filters: [{ field: 'status', op: 'eq', value: 'Qualified' }] });
    expect(body.columns).toEqual(expect.arrayContaining(['owner', 'updatedAt']));
    await waitFor(() => expect(lastListParams()).toMatchObject({ view: 'v3' }));
  });
});

describe('layouts on forms', () => {
  it('shows only the fields of the user\'s layout', async () => {
    state.sections = [{ name: 'Quick capture', fields: ['lastName', 'status'] }];
    const user = userEvent.setup();
    renderAt('/leads');
    await user.click(await screen.findByRole('button', { name: 'New lead' }));
    const dialog = await screen.findByRole('dialog', { name: 'New lead' });
    expect(within(dialog).getByText('Quick capture')).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: /Last Name/ })).toBeInTheDocument();
    expect(within(dialog).queryByRole('textbox', { name: /Company Name/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Lead Information')).not.toBeInTheDocument();
  });
});
