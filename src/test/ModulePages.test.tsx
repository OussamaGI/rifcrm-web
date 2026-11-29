/**
 * Renders the metadata-driven module pages against real API responses
 * (captured from the seeded demo org into ./fixtures).
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { NotifierProvider } from '../components/Notifier';
import { ModulePage } from '../crm/ModulePage';
import modules from './fixtures/modules.json';
import leads from './fixtures/leads.json';
import lead from './fixtures/lead.json';
import related from './fixtures/lead-related.json';

const requests: { method: string; url: string; body?: unknown; params?: unknown }[] = [];

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  const respond = (url: string) => {
    if (url === '/modules') return modules;
    if (url === '/leads') return leads;
    if (url === `/leads/${lead.id}`) return lead;
    if (url === `/leads/${lead.id}/related`) return related;
    if (url === '/leads/new-id') return { ...lead, id: 'new-id' };
    if (url === '/leads/new-id/related') return related;
    if (url === '/users') return { data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } };
    return { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } };
  };
  return {
    ...actual,
    api: {
      get: async (url: string, config?: { params?: unknown }) => {
        requests.push({ method: 'get', url, params: config?.params });
        return { data: respond(url) };
      },
      post: async (url: string, body: unknown) => {
        requests.push({ method: 'post', url, body });
        return { data: { ...lead, id: 'new-id' } };
      },
      patch: async (url: string, body: unknown) => {
        requests.push({ method: 'patch', url, body });
        return { data: lead };
      },
      delete: async () => ({ data: { deleted: 1, unlinked: 0 } }),
    },
  };
});

// Stable references, like the memoized value of the real AuthProvider.
const auth = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth.value }));
auth.value = { user: { id: lead.owner.id, firstName: 'Amina', lastName: 'Admin', email: 'admin@demo.local' }, can: () => true };

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/:module" element={<ModulePage />} />
            <Route path="/:module/:id" element={<ModulePage />} />
          </Routes>
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  requests.length = 0;
});

describe('module list page', () => {
  it('renders columns from field metadata and the records', async () => {
    renderAt('/leads');
    expect(await screen.findByRole('heading', { name: 'Leads' })).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Leads' });
    expect(within(table).getByText('Yasmine Alaoui')).toBeInTheDocument();
    for (const column of ['Name', 'Company Name', 'Email', 'Lead Status', 'Priority Level', 'Owner']) {
      expect(within(table).getByText(column)).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'New lead' })).toBeInTheDocument();
  });

  it('sends filters and sorting as query params', async () => {
    renderAt('/leads?status=New');
    await screen.findByRole('table', { name: 'Leads' });
    await userEvent.click(screen.getByText('Company Name'));
    await waitFor(() =>
      expect(requests.some((r) => r.url === '/leads' && (r.params as Record<string, unknown>).sort === 'company' && (r.params as Record<string, unknown>).status === 'New')).toBe(true),
    );
  });

  it('opens a create form generated from the module sections', async () => {
    renderAt('/leads');
    await userEvent.click(await screen.findByRole('button', { name: 'New lead' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Lead Information')).toBeInTheDocument();
    expect(within(dialog).getByText('Company Details')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/Converted At/)).not.toBeInTheDocument(); // read-only fields are not editable

    await userEvent.click(within(dialog).getByRole('button', { name: 'Create lead' }));
    expect(await within(dialog).findByText('Last Name is required')).toBeInTheDocument();

    await userEvent.type(within(dialog).getByRole('textbox', { name: /Last Name/ }), 'Smith');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create lead' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'post')).toBeTruthy());
    const created = requests.find((r) => r.method === 'post')!;
    expect(created.url).toBe('/leads');
    expect(created.body).toMatchObject({ lastName: 'Smith', status: 'New', priority: 'Medium', ownerId: lead.owner.id });
  });
});

describe('record detail page', () => {
  it('shows sections, record info, related records and actions', async () => {
    renderAt(`/leads/${lead.id}`);
    expect(await screen.findByRole('heading', { name: 'Yasmine Alaoui' })).toBeInTheDocument();
    expect(screen.getByText('Lead Information')).toBeInTheDocument();
    expect(screen.getByText('Sahara Foods')).toBeInTheDocument();
    expect(screen.queryByText('Conversion')).not.toBeInTheDocument(); // empty system section is hidden
    expect(screen.getByText('Record info')).toBeInTheDocument();
    expect(await screen.findByText('Qualify Sahara Foods budget')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Convert' })).toBeInTheDocument();
  });

  it('edits only the fields that changed', async () => {
    renderAt(`/leads/${lead.id}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    const company = within(dialog).getByRole('textbox', { name: /Company Name/ });
    await userEvent.clear(company);
    await userEvent.type(company, 'Sahara Foods Group');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'patch')).toBeTruthy());
    expect(requests.find((r) => r.method === 'patch')!.body).toEqual({ company: 'Sahara Foods Group' });
  });

  it('opens lead conversion', async () => {
    renderAt(`/leads/${lead.id}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Convert' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('textbox', { name: /Account name/ })).toHaveValue('Sahara Foods');
  });
});
