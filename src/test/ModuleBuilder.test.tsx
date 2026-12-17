/** Module builder pages against the captured standard-module metadata. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { NotifierProvider } from '../components/Notifier';
import { ModuleBuilderPage } from '../pages/admin/modules/ModuleBuilderPage';
import { ModulesPage } from '../pages/admin/modules/ModulesPage';
import modules from './fixtures/modules.json';

const requests: { method: string; url: string; body?: unknown }[] = [];
const leads = { ...modules.data[0], version: 1, createdAt: '2026-11-28T00:00:00Z', updatedAt: '2026-11-28T00:00:00Z' };
const LAYOUTS = [
  { id: 'standard', name: 'Standard layout', description: null, sections: leads.sections, roleIds: [], isStandard: true, createdAt: '', updatedAt: '' },
  { id: 'l1', name: 'Rep layout', description: 'Short form', sections: [{ name: 'Main', fields: ['lastName', 'status'] }], roleIds: [], isStandard: false, createdAt: '', updatedAt: 'v1' },
];

/** A custom module with a custom field that can be deleted. */
const SCORE = { ...leads.fields[0]!, id: 'f-score', name: 'score', label: 'Score', type: 'integer', isSystem: false, required: false };
const PROJECTS = {
  ...leads, id: 'm-projects', name: 'projects', displayName: 'Projects', singularName: 'Project', isSystem: false, titleFields: ['lastName'],
  fields: [...leads.fields, SCORE], sections: [...leads.sections, { name: 'Scoring', fields: ['score'] }],
};

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        requests.push({ method: 'get', url });
        if (url === '/modules') return { data: { data: modules.data.map((m, i) => ({ ...m, recordCount: i, version: 1 })) } };
        if (url === '/modules/leads') return { data: leads };
        if (url === '/modules/leads/layouts') return { data: { data: LAYOUTS } };
        if (url === '/modules/projects') return { data: PROJECTS };
        return { data: { data: [] } };
      },
      post: async (url: string, body: unknown) => {
        requests.push({ method: 'post', url, body });
        return { data: body };
      },
      patch: async (url: string, body: unknown) => {
        requests.push({ method: 'patch', url, body });
        return { data: body };
      },
      put: async (url: string, body: unknown) => {
        requests.push({ method: 'put', url, body });
        return { data: leads };
      },
      delete: async (url: string) => {
        requests.push({ method: 'delete', url });
        if (url === '/modules/projects/fields/score') return { data: { deleted: true, valuesCleared: 2, workflowsSwitchedOff: [{ id: 'w1', name: 'Hot projects' }] } };
        return { data: {} };
      },
    },
  };
});

const auth = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth.value }));
auth.value = { user: { id: 'u1', firstName: 'Amina', lastName: 'Admin' }, can: () => true };

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/settings/modules" element={<ModulesPage />} />
            <Route path="/settings/modules/:name" element={<ModuleBuilderPage />} />
          </Routes>
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  requests.length = 0;
});

describe('module builder', () => {
  it('lists every module with counts', async () => {
    renderAt('/settings/modules');
    const table = await screen.findByRole('table', { name: 'Modules' });
    expect(await within(table).findByRole('link', { name: 'Opportunities' })).toBeInTheDocument();
    expect(requests[0]).toMatchObject({ url: '/modules' });
    // Standard modules cannot be disabled.
    expect(within(table).getByRole('switch', { name: 'Leads enabled' })).toBeDisabled();
  });

  it('shows the fields of a module grouped by section', async () => {
    renderAt('/settings/modules/leads');
    const table = await screen.findByRole('table', { name: 'Leads fields' });
    expect(within(table).getByText('Lead Information')).toBeInTheDocument();
    expect(within(table).getByText('leadSource')).toBeInTheDocument();
    // Standard fields cannot be deleted.
    expect(within(table).queryByRole('button', { name: /^Delete / })).not.toBeInTheDocument();
  });

  it('adds a picklist field with only the options its type accepts', async () => {
    renderAt('/settings/modules/leads');
    await userEvent.click(await screen.findByRole('button', { name: 'Add field' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/^Label/), 'Lead Score Band');
    expect(within(dialog).getByLabelText(/^API name/)).toHaveValue('leadScoreBand');

    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Type' }));
    await userEvent.click(await screen.findByRole('option', { name: /^Picklist/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add field' }));
    expect(await within(dialog).findByText('Add at least one value')).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(/^Values/), 'Hot{enter}Warm{enter}Cold');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Required' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add field' }));

    await waitFor(() => expect(requests.find((r) => r.method === 'post')).toBeTruthy());
    expect(requests.find((r) => r.method === 'post')).toMatchObject({
      url: '/modules/leads/fields',
      body: { name: 'leadScoreBand', type: 'picklist', label: 'Lead Score Band', required: true, isUnique: false, defaultValue: null, options: { values: ['Hot', 'Warm', 'Cold'] } },
    });
  });

  it('only sends presentation changes for standard fields', async () => {
    renderAt('/settings/modules/leads');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Company Name' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('checkbox', { name: 'Required' })).toBeDisabled();
    const label = within(dialog).getByLabelText(/^Label/);
    await userEvent.clear(label);
    await userEvent.type(label, 'Organisation');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save field' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'patch')).toBeTruthy());
    const patch = requests.find((r) => r.method === 'patch')!;
    expect(patch.url).toBe('/modules/leads/fields/company');
    expect(Object.keys(patch.body as object).sort()).toEqual(['helpText', 'label', 'section', 'showInList']);
  });

  it('reorders sections in the layout designer and saves the layout', async () => {
    renderAt('/settings/modules/leads?tab=layout');
    const save = await screen.findByRole('button', { name: 'Save layout' });
    expect(save).toBeDisabled();
    const second = leads.sections[1]!.name;
    await userEvent.click(screen.getByRole('button', { name: `Move section ${second} up` }));
    await userEvent.click(save);
    await waitFor(() => expect(requests.find((r) => r.method === 'put')).toBeTruthy());
    const body = requests.find((r) => r.method === 'put')!.body as { sections: { name: string }[] };
    expect(body.sections[0]!.name).toBe(second);
    expect(body.sections).toHaveLength(leads.sections.length);
  });

  it('edits a custom layout: adds fields from the palette, keeps required fields and saves', async () => {
    const user = userEvent.setup();
    renderAt('/settings/modules/leads?tab=layout&layout=l1');
    expect(await screen.findByRole('textbox', { name: 'Layout name' })).toHaveValue('Rep layout');
    expect(screen.getByRole('button', { name: 'Remove Last Name from layout' })).toBeDisabled();

    const palette = screen.getByRole('list', { name: 'Available fields' });
    expect(within(palette).queryByText('Last Name')).not.toBeInTheDocument();
    await user.click(within(palette).getByRole('button', { name: 'Add Company Name' }));
    await user.click(within(palette).getByRole('button', { name: 'Add Email' }));
    await user.click(screen.getByRole('button', { name: 'Remove Email from layout' }));

    await user.click(screen.getByRole('button', { name: 'Save layout' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'patch' && r.url === '/modules/leads/layouts/l1')).toBeTruthy());
    expect(requests.find((r) => r.url === '/modules/leads/layouts/l1')!.body).toMatchObject({
      name: 'Rep layout',
      description: 'Short form',
      sections: [{ name: 'Main', fields: ['lastName', 'status', 'company'] }],
      roleIds: [],
    });
  });

  it('says which workflows were switched off when a field is deleted', async () => {
    renderAt('/settings/modules/projects');
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Score' }));
    const dialog = await screen.findByRole('dialog', { name: /Delete the “Score” field/ });
    expect(dialog).toHaveTextContent('Workflows whose criteria or trigger use it are switched off');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete field' }));
    expect(await screen.findByText(/Switched off the workflow that used it: Hot projects/)).toBeInTheDocument();
    expect(screen.getByText(/2 values cleared/)).toBeInTheDocument();
    expect(requests).toContainEqual({ method: 'delete', url: '/modules/projects/fields/score' });
  });
});
