/** Phase 21: blueprints (BP-1 to BP-12), record notes (MOD-12) in the web app. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { Blueprint, CrmRecord, ModuleDef, RecordBlueprint, RecordNote } from '../api/types';
import { NotifierProvider } from '../components/Notifier';
import { BlueprintBars } from '../crm/BlueprintBar';
import { NotesCard } from '../crm/NotesCard';
import { FieldDialog } from '../pages/admin/modules/FieldDialog';
import { BlueprintPage } from '../pages/blueprints/BlueprintPage';
import { BlueprintsPage } from '../pages/blueprints/BlueprintsPage';
import modules from './fixtures/modules.json';

// React Flow needs a real layout engine; jsdom gets a stand-in.
vi.mock('../pages/blueprints/BlueprintCanvas', () => ({
  default: ({ label }: { label: string }) => <div role="group" aria-label={label} />,
  autoLayout: (states: unknown) => states,
  ANY_STATE: '__any__',
  STATE_DRAG_TYPE: 'application/x-rifcrm-state',
}));

const leads = (modules as { data: ModuleDef[] }).data.find((m) => m.name === 'leads')!;
const VALUES = ['New', 'Contacted', 'Qualified', 'Unqualified', 'Converted'];
const BP: Blueprint = {
  id: 'b1', name: 'Lead qualification', description: null,
  module: { name: 'leads', displayName: 'Leads', singularName: 'Lead' },
  layout: { id: 'standard', name: 'Standard layout' },
  field: { name: 'status', label: 'Lead Status', values: VALUES },
  isActive: false, activatedAt: null, stateCount: 2, transitionCount: 0, recordCount: 3, createdAt: '', updatedAt: '2026-12-21T09:00:00Z',
  criteria: [],
  states: [{ value: 'New', start: true, x: 0, y: 0 }, { value: 'Contacted', start: false, x: 240, y: 0 }],
  transitions: [],
  counts: { New: 2, Contacted: 1 },
};
const NOTE: RecordNote = {
  id: 'n1', body: 'Called, no answer', author: { id: 'u1', firstName: 'Amina', lastName: 'Admin', avatarUrl: null },
  transition: { blueprintId: 'b1', id: 't1', label: 'Contact' }, canEdit: false, canDelete: true, createdAt: '2026-12-21T09:00:00Z', updatedAt: '2026-12-21T09:00:00Z',
};

const state = vi.hoisted(() => ({ bp: null as unknown, patchError: null as unknown }));
const requests: { method: string; url: string; body?: unknown }[] = [];
vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        requests.push({ method: 'get', url });
        if (url === '/modules') return { data: modules };
        if (url === '/blueprints') return { data: { data: [BP] } };
        if (url === '/blueprints/b1') return { data: state.bp };
        if (url === '/blueprints/b1/runs') return { data: { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } } };
        if (url === '/modules/leads/layouts') {
          return { data: { data: [{ id: 'standard', name: 'Standard layout', description: null, roleIds: [], isStandard: true, createdAt: '', updatedAt: '', sections: [{ id: 's', name: 'Info', fields: leads.fields.map((f) => f.name) }] },
            { id: 'rams', name: 'RAMS', description: null, roleIds: ['r-admin', 'r-rep'], isStandard: false, createdAt: '2026-12-01T00:00:00Z', updatedAt: '', sections: [{ id: 's', name: 'Info', fields: ['firstName', 'lastName', 'company', 'status'] }] }] } };
        }
        if (url === '/roles') {
          return { data: { data: [
            { id: 'r-admin', name: 'admin', displayName: 'Admin', permissions: ['*'] },
            { id: 'r-rep', name: 'sales_rep', displayName: 'Sales Rep', permissions: ['leads:create', 'leads:read'] },
            { id: 'r-mgr', name: 'manager', displayName: 'Manager', permissions: ['leads:*'] },
            { id: 'r-viewer', name: 'viewer', displayName: 'Viewer', permissions: ['leads:read'] },
          ] } };
        }
        if (url === '/leads/l1/notes') return { data: { data: [NOTE], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } } };
        if (url === '/users') return { data: { data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } } };
        return { data: { data: [] } };
      },
      post: async (url: string, body: unknown) => {
        requests.push({ method: 'post', url, body });
        if (url === '/blueprints') return { data: { ...BP, id: 'b2' } };
        return { data: {} };
      },
      patch: async (url: string, body: unknown) => {
        requests.push({ method: 'patch', url, body });
        if (state.patchError) throw state.patchError;
        state.bp = { ...(state.bp as object), ...(body as object), updatedAt: new Date().toISOString() };
        return { data: state.bp };
      },
      delete: async (url: string) => {
        requests.push({ method: 'delete', url });
        return { data: {} };
      },
    },
  };
});

vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', firstName: 'Amina', lastName: 'Admin', timezone: 'Europe/Paris' }, can: () => true }) }));

function renderAt(path: string, extra?: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/settings/blueprints" element={<BlueprintsPage />} />
            <Route path="/settings/blueprints/:id" element={<BlueprintPage />} />
            <Route path="/leads/:id" element={extra} />
          </Routes>
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

/** Phone width: the designer shows the states and transitions lists instead of the canvas. */
const phoneWidth = () => vi.stubGlobal('matchMedia', (query: string) => ({ matches: /max-width/.test(query), media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
afterEach(() => vi.unstubAllGlobals());

beforeEach(() => {
  requests.length = 0;
  state.bp = structuredClone(BP);
  state.patchError = null;
});

describe('blueprints list', () => {
  it('lists blueprints and creates one on a picklist field of the chosen layout', async () => {
    const user = userEvent.setup();
    renderAt('/settings/blueprints');
    const table = await screen.findByRole('table', { name: 'Blueprints' });
    expect(within(table).getByText('Lead qualification')).toBeInTheDocument();
    expect(within(table).getByText('Off')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'New blueprint' }));
    const dialog = await screen.findByRole('dialog', { name: 'New blueprint' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Priority flow');
    await user.click(within(dialog).getByRole('combobox', { name: 'Module' }));
    await user.click(await screen.findByRole('option', { name: 'Leads' }));
    await user.click(within(dialog).getByRole('combobox', { name: 'Picklist field' }));
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent);
    expect(options).toContain('Priority Level');
    expect(options).not.toContain('Email');
    await user.click(screen.getByRole('option', { name: 'Priority Level' }));
    await user.click(within(dialog).getByRole('button', { name: 'Create and design' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'post')?.body).toEqual({ name: 'Priority flow', description: null, module: 'leads', layoutId: 'standard', field: 'priority' }));
  });
});

describe('blueprint designer', () => {
  it('adds a transition from the list view and saves its Before, During and After settings', async () => {
    const user = userEvent.setup();
    phoneWidth();
    renderAt('/settings/blueprints/b1');
    const states = await screen.findByRole('table', { name: 'States' });
    expect(screen.queryByRole('group', { name: /Flowchart/ })).not.toBeInTheDocument();
    expect(within(states).getByText('2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add transition' }));
    const panel = screen.getByRole('complementary', { name: 'Selection' });
    const labelBox = within(panel).getByRole('textbox', { name: 'Label' });
    await user.clear(labelBox);
    await user.type(labelBox, 'Contact');
    await user.click(within(panel).getByRole('checkbox', { name: 'The record owner' }));

    await user.click(within(panel).getByRole('tab', { name: 'During' }));
    await user.click(within(panel).getByRole('combobox', { name: 'Add a field' }));
    // The blueprint's own field can't be filled in during its transitions.
    expect(screen.queryByRole('option', { name: 'Lead Status' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: 'Phone' }));
    await user.click(within(panel).getByRole('checkbox', { name: 'Required' }));
    await user.click(within(panel).getByRole('combobox', { name: 'Note' }));
    await user.click(await screen.findByRole('option', { name: 'Required note' }));

    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(requests.some((r) => r.method === 'patch')).toBe(true));
    const body = requests.find((r) => r.method === 'patch')!.body as Blueprint;
    expect(body.transitions).toHaveLength(1);
    expect(body.transitions[0]).toMatchObject({
      label: 'Contact', from: ['New'], to: 'Contacted',
      before: { owner: true, userIds: [], roleIds: [], criteria: [] },
      during: { fields: [{ field: 'phone', required: true }], note: 'required' },
      after: { actions: [] },
    });
  });

  it('has the details beside the canvas: name, description, available states, criteria, and run history', async () => {
    const user = userEvent.setup();
    renderAt('/settings/blueprints/b1');
    const details = await screen.findByRole('region', { name: 'Blueprint details' });
    await user.type(within(details).getByRole('textbox', { name: 'Description' }), 'From first call to qualified');
    const available = within(details).getByRole('region', { name: 'Available states' });
    expect(within(available).getAllByRole('button').map((b) => b.textContent)).toEqual(['Qualified', 'Unqualified', 'Converted']);
    await user.click(within(available).getByLabelText('Add Qualified as a state'));
    expect(within(available).queryByText('Qualified')).not.toBeInTheDocument();
    await user.click(within(details).getByRole('button', { name: 'Criteria' }));
    expect(await screen.findByRole('dialog', { name: 'Which records follow it' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'patch')?.body).toMatchObject({ description: 'From first call to qualified', states: [{ value: 'New' }, { value: 'Contacted' }, { value: 'Qualified' }] }));
    await user.click(screen.getByRole('button', { name: 'Run history' }));
    expect(await screen.findByText('No moves yet.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Blueprint details' })).not.toBeInTheDocument();
  });

  it('shows the canvas without a view switch, and warns only when no role creates records in the layout (UX-24)', async () => {
    renderAt('/settings/blueprints/b1');
    expect(await screen.findByRole('group', { name: /Flowchart of Lead qualification/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Auto layout' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'List' })).not.toBeInTheDocument();
    // Managers create leads in the standard layout, so there is nothing to warn about.
    await waitFor(() => expect(requests.some((r) => r.url === '/roles')).toBe(true));
    expect(screen.queryByTestId('layout-note')).not.toBeInTheDocument();
  });

  it('makes a transition common with chosen states only', async () => {
    const user = userEvent.setup();
    state.bp = { ...BP, states: [...BP.states, { value: 'Qualified', start: false, x: 480, y: 0 }, { value: 'Unqualified', start: false, x: 240, y: 160 }] };
    phoneWidth();
    renderAt('/settings/blueprints/b1');
    await user.click(await screen.findByRole('button', { name: 'Add transition' }));
    const panel = screen.getByRole('complementary', { name: 'Selection' });
    const labelBox = within(panel).getByRole('textbox', { name: 'Label' });
    await user.clear(labelBox);
    await user.type(labelBox, 'Mark as lost');
    await user.click(within(panel).getByRole('combobox', { name: 'To' }));
    await user.click(await screen.findByRole('option', { name: 'Unqualified' }));
    await user.click(within(panel).getByRole('checkbox', { name: 'Common transition' }));
    expect(within(panel).getByRole('radio', { name: 'Every state' })).toBeChecked();
    expect(within(panel).queryByRole('combobox', { name: 'Common with' })).not.toBeInTheDocument();
    await user.click(within(panel).getByRole('radio', { name: 'Chosen states' }));
    // Starts with every other state; untick Qualified.
    const chosen = within(panel).getByRole('combobox', { name: 'Common with' }).closest('.MuiAutocomplete-root') as HTMLElement;
    await user.click(within(chosen).getByText('Qualified').parentElement!.querySelector('svg')!);
    expect(within(screen.getByRole('table', { name: 'Transitions' })).getByText('Common: New, Contacted')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(requests.some((r) => r.method === 'patch')).toBe(true));
    const body = requests.find((r) => r.method === 'patch')!.body as Blueprint;
    expect(body.transitions[0]).toMatchObject({ label: 'Mark as lost', from: ['New', 'Contacted'], to: 'Unqualified', common: true });
  });

  it('switches blueprints on and off from the list, with the activation problems', async () => {
    const user = userEvent.setup();
    state.patchError = Object.assign(new Error('Request failed'), {
      isAxiosError: true,
      response: { status: 422, data: { error: { code: 'BLUEPRINT_INVALID', message: 'The blueprint can’t be switched on', details: [{ path: 'transitions', message: 'Add at least one transition' }, { path: 'states.1', message: 'Contacted can’t be reached' }] } } },
    });
    renderAt('/settings/blueprints');
    await user.click(await screen.findByRole('switch', { name: 'Lead qualification active' }));
    expect(await screen.findByText('Lead qualification can\'t be switched on yet:')).toBeInTheDocument();
    expect(screen.getByText('Add at least one transition')).toBeInTheDocument();
    expect(screen.getByText('Contacted can’t be reached')).toBeInTheDocument();
    expect(requests.find((r) => r.method === 'patch')).toEqual({ method: 'patch', url: '/blueprints/b1', body: { isActive: true } });
    // The switch doesn't open the blueprint.
    expect(screen.getByRole('table', { name: 'Blueprints' })).toBeInTheDocument();
  });

  it('gives a selected transition the whole column, hiding the details until it is closed', async () => {
    const user = userEvent.setup();
    phoneWidth();
    renderAt('/settings/blueprints/b1');
    await user.click(await screen.findByRole('button', { name: 'Add transition' }));
    expect(await screen.findByRole('tab', { name: 'Before' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Blueprint details' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close transition' }));
    expect(screen.getByRole('region', { name: 'Blueprint details' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Before' })).not.toBeInTheDocument();
  });

  it('colours transitions blue by default and saves a chosen colour', async () => {
    const user = userEvent.setup();
    phoneWidth();
    renderAt('/settings/blueprints/b1');
    await user.click(await screen.findByRole('button', { name: 'Add transition' }));
    const colours = screen.getByRole('radiogroup', { name: 'Colour' });
    expect(within(colours).getByRole('radio', { name: 'Blue' })).toHaveAttribute('aria-checked', 'true');
    await user.click(within(colours).getByRole('radio', { name: 'Green' }));
    expect(within(colours).getByRole('radio', { name: 'Green' })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect((requests.find((r) => r.method === 'patch')?.body as { transitions: { color: string | null }[] }).transitions.at(-1)?.color).toBe('#2e7d32'));
  });

  it('shows the status, not a switch, on the blueprint page', async () => {
    renderAt('/settings/blueprints/b1');
    await screen.findByRole('region', { name: 'Blueprint details' });
    expect(screen.getByText('Off')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /Off|Active/ })).not.toBeInTheDocument();
  });

  it('removes a state with the transitions that need it, after confirmation', async () => {
    const user = userEvent.setup();
    state.bp = { ...BP, transitions: [{ id: 't1', label: 'Contact', from: ['New'], to: 'Contacted', before: { owner: false, userIds: [], roleIds: [], criteria: [] }, during: { fields: [], note: 'off' }, after: { actions: [] } }] };
    phoneWidth();
    renderAt('/settings/blueprints/b1');
    await user.click(await screen.findByRole('button', { name: 'Remove Contacted' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/These transitions are removed with it: Contact/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(within(screen.getByRole('table', { name: 'States' })).queryByText('Contacted')).not.toBeInTheDocument();
    expect(screen.getByText('No transitions yet.')).toBeInTheDocument();
  });
});

describe('record page', () => {
  const record = { id: 'l1', module: 'leads', title: 'Ada Lovelace', data: { status: 'New' }, refs: {} } as unknown as CrmRecord;
  const BARS: RecordBlueprint[] = [{
    blueprint: { id: 'b1', name: 'Lead qualification', field: 'status', fieldLabel: 'Lead Status' },
    state: 'New',
    flow: { states: BP.states, transitions: [{ id: 't1', label: 'Contact', from: ['New'], to: 'Contacted' }, { id: 't2', label: 'Disqualify', from: null, to: 'Unqualified' }] },
    transitions: [
      { id: 't1', label: 'Contact', to: 'Contacted', fields: [], note: 'required' },
      { id: 't2', label: 'Disqualify', to: 'Unqualified', color: '#d32f2f', fields: [], note: 'off' },
    ],
  }];

  it('shows the state and makes a move with a required note', async () => {
    const user = userEvent.setup();
    renderAt('/leads/l1', <BlueprintBars module={leads} record={record} blueprints={BARS} />);
    const bar = await screen.findByRole('region', { name: 'Blueprint Lead qualification' });
    expect(within(bar).getByText('New')).toBeInTheDocument();
    // Each button has its transition's colour: blue by default.
    expect(within(bar).getByRole('button', { name: 'Contact' })).toHaveStyle({ backgroundColor: 'rgb(25, 118, 210)' });
    expect(within(bar).getByRole('button', { name: 'Disqualify' })).toHaveStyle({ backgroundColor: 'rgb(211, 47, 47)' });
    await user.click(within(bar).getByRole('button', { name: 'Contact' }));
    const dialog = await screen.findByRole('dialog', { name: 'Contact' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Note' }), 'Left a voicemail');
    await user.click(within(dialog).getByRole('button', { name: 'Contact' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'post')).toEqual({ method: 'post', url: '/leads/l1/transitions/t1', body: { data: {}, note: 'Left a voicemail' } }));
  });

  it('asks for confirmation when a transition needs nothing filled in', async () => {
    const user = userEvent.setup();
    renderAt('/leads/l1', <BlueprintBars module={leads} record={record} blueprints={BARS} />);
    await user.click(await screen.findByRole('button', { name: 'Disqualify' }));
    const dialog = await screen.findByRole('dialog', { name: 'Disqualify?' });
    await user.click(within(dialog).getByRole('button', { name: 'Disqualify' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'post')?.url).toBe('/leads/l1/transitions/t2'));
  });

  it('lists notes, marks transition notes and adds a note', async () => {
    const user = userEvent.setup();
    renderAt('/leads/l1', <NotesCard module="leads" recordId="l1" canAdd />);
    expect(await screen.findByText('Called, no answer')).toBeInTheDocument();
    expect(screen.getByText('Contact')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit note' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete note' })).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Add a note' }), 'Sent the brochure');
    await user.click(screen.getByRole('button', { name: 'Add note' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'post')).toEqual({ method: 'post', url: '/leads/l1/notes', body: { body: 'Sent the brochure' } }));
  });
});

describe('picklist value rename (BP-3)', () => {
  it('sends a value edited in place as a rename', async () => {
    const user = userEvent.setup();
    const priority = { ...leads.fields.find((f) => f.name === 'priority')!, isSystem: false };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <NotifierProvider>
          <FieldDialog module={leads} field={priority} open onClose={() => {}} />
        </NotifierProvider>
      </QueryClientProvider>,
    );
    const values = await screen.findByRole('textbox', { name: 'Values' });
    await user.clear(values);
    await user.type(values, 'Low{enter}Normal{enter}High');
    expect(screen.getByRole('combobox', { name: 'Medium becomes' })).toHaveTextContent('Normal');
    await user.click(screen.getByRole('button', { name: 'Save field' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'patch')?.body).toMatchObject({ options: { values: ['Low', 'Normal', 'High'] }, renameValues: [{ from: 'Medium', to: 'Normal' }] }));
  });
});
