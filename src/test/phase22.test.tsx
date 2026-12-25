/** Phase 22: wizards (WIZ-1 to WIZ-12) in the web app. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { ModuleDef, MyWizard, Wizard, WizardSummary } from '../api/types';
import { NotifierProvider } from '../components/Notifier';
import { DraftsDialog } from '../crm/DraftsDialog';
import { RecordWizardDialog } from '../crm/RecordWizardDialog';
import { WizardPage } from '../pages/wizards/WizardPage';
import { WizardsPage } from '../pages/wizards/WizardsPage';
import modules from './fixtures/modules.json';

const leads = (modules as { data: ModuleDef[] }).data.find((m) => m.name === 'leads')!;
const SECTIONS = [{ name: 'Info', fields: ['firstName', 'lastName', 'company', 'email', 'status', 'industry'] }];
const SUMMARY: WizardSummary = {
  id: 'w1', name: 'Lead intake', description: 'Three steps',
  module: { name: 'leads', displayName: 'Leads', singularName: 'Lead' },
  layout: { id: 'standard', name: 'Standard layout' },
  roleIds: ['r-admin'], allowDrafts: true, isActive: false, activatedAt: null, screenCount: 2, problems: [], createdAt: '', updatedAt: '',
};
const WIZARD: Wizard = {
  ...SUMMARY,
  screens: [
    { id: 's1', name: 'Person', description: null, sections: [{ name: 'Who', fields: ['firstName', 'lastName', 'status'] }], labels: {}, buttons: [] },
    { id: 's2', name: 'Company', description: 'About the company', sections: [{ name: 'Where', fields: ['company'] }], labels: { save: 'Finish' },
      buttons: [{ id: 'b1', label: 'Start over', color: '#2e7d32', position: 'after', action: 'goto', screenId: 's1', functionId: null, confirm: null }] },
  ],
  layoutSections: SECTIONS,
};
const MINE: MyWizard = { id: 'w1', name: 'Lead intake', description: null, layout: WIZARD.layout, allowDrafts: true, screens: WIZARD.screens };

const state = vi.hoisted(() => ({ wizard: null as unknown, patchError: null as unknown }));
const requests: { method: string; url: string; body?: unknown }[] = [];
vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        requests.push({ method: 'get', url });
        if (url === '/modules') return { data: modules };
        if (url === '/wizards') return { data: { data: [SUMMARY, { ...SUMMARY, id: 'w2', name: 'Quick lead', problems: ['Assign the wizard to at least one role'], roleIds: [] }] } };
        if (url === '/wizards/w1') return { data: state.wizard };
        if (url === '/roles') return { data: { data: [{ id: 'r-admin', name: 'admin', displayName: 'Admin', permissions: ['*'] }, { id: 'r-rep', name: 'sales_rep', displayName: 'Sales Rep', permissions: [] }] } };
        if (url === '/modules/leads/layouts') return { data: { data: [{ id: 'standard', name: 'Standard layout', description: null, roleIds: [], isStandard: true, createdAt: '', updatedAt: '', sections: [] }] } };
        if (url === '/users') return { data: { data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } } };
        if (url === '/wizard-drafts') return { data: { data: [{ id: 'd1', title: 'Wanda Wizard', wizard: { id: 'w1', name: 'Lead intake', isActive: true }, screen: { id: 's2', name: 'Company' }, values: { lastName: 'Wizard' }, expiresAt: '2027-03-24T00:00:00Z', createdAt: '', updatedAt: '2026-12-24T09:00:00Z' }] } };
        return { data: { data: [] } };
      },
      post: async (url: string, body: unknown) => {
        requests.push({ method: 'post', url, body });
        if (url === '/wizard-drafts') return { data: { id: 'd2', title: 'Draft', values: body } };
        if (url === '/leads') return { data: { id: 'l1', module: 'leads', title: 'Wizard', data: body, refs: {} } };
        return { data: {} };
      },
      patch: async (url: string, body: unknown) => {
        requests.push({ method: 'patch', url, body });
        if (state.patchError) throw state.patchError;
        state.wizard = { ...(state.wizard as object), ...(body as object) };
        return { data: state.wizard };
      },
      delete: async (url: string) => { requests.push({ method: 'delete', url }); return { data: {} }; },
    },
  };
});
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', firstName: 'Amina', lastName: 'Admin', email: 'a@x', timezone: 'Europe/Paris' }, can: () => true }) }));

function wrap(ui: React.ReactNode, path = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/settings/wizards" element={<WizardsPage />} />
            <Route path="/settings/wizards/:id" element={<WizardPage />} />
            <Route path="*" element={ui} />
          </Routes>
        </MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  requests.length = 0;
  state.wizard = structuredClone(WIZARD);
  state.patchError = null;
});

describe('wizards list (WIZ-1)', () => {
  it('lists wizards, shows what keeps one from being switched on, and switches one on', async () => {
    const user = userEvent.setup();
    wrap(null, '/settings/wizards');
    const table = await screen.findByRole('table', { name: 'Wizards' });
    expect(within(table).getByText('Lead intake')).toBeInTheDocument();
    expect(within(table).getByText(/Assign the wizard to at least one role/)).toBeInTheDocument();
    await user.click(within(table).getByRole('switch', { name: 'Lead intake active' }));
    await waitFor(() => expect(requests).toContainEqual({ method: 'patch', url: '/wizards/w1', body: { isActive: true } }));
  });
});

describe('wizard builder (WIZ-2, WIZ-3, WIZ-12)', () => {
  it('adds a screen, places a field on it and saves the screens', async () => {
    const user = userEvent.setup();
    wrap(null, '/settings/wizards/w1');
    const list = await screen.findByRole('list', { name: 'Screens' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Add screen' }));
    expect(screen.getByLabelText(/Screen name/)).toHaveValue('Screen 3');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    // a new screen without fields can't be switched on
    expect(screen.getByTestId('activation-problems')).toHaveTextContent('The screen “Screen 3” has no fields');
    const unplaced = screen.getAllByRole('list', { name: 'Fields not on a screen' })[0]!;
    await user.click(within(unplaced).getByRole('button', { name: 'Add to this screen: Email' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(requests.some((r) => r.method === 'patch' && r.url === '/wizards/w1')).toBe(true));
    const body = requests.find((r) => r.method === 'patch')!.body as { screens: { name: string; sections: { fields: string[] }[] }[] };
    expect(body.screens.map((s) => s.name)).toEqual(['Person', 'Company', 'Screen 3']);
    expect(body.screens[2]!.sections[0]!.fields).toEqual(['email']);
  });

  it('flags a required field that is on no screen and a button without a target', async () => {
    const user = userEvent.setup();
    state.wizard = { ...structuredClone(WIZARD), screens: [{ ...WIZARD.screens[0]!, sections: [{ name: 'Who', fields: ['firstName', 'lastName'] }] }] };
    wrap(null, '/settings/wizards/w1');
    expect(await screen.findByTestId('activation-problems')).toHaveTextContent('Place every required field on a screen: Lead Status');
    await user.click(screen.getByRole('button', { name: 'Add button' }));
    const fs = screen.getByRole('group', { name: 'Custom button 1' });
    await user.click(within(fs).getByLabelText('What it does'));
    await user.click(screen.getByRole('option', { name: 'Go to a screen' }));
    expect(screen.getByText(/needs a screen to go to/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it("won't delete a screen that a button goes to", async () => {
    const user = userEvent.setup();
    wrap(null, '/settings/wizards/w1');
    await user.click(await screen.findByRole('button', { name: 'Delete screen Person' }));
    expect(await screen.findByText(/Change the buttons that go to “Person” first/)).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Screens' })).getAllByRole('listitem')).toHaveLength(2);
  });
});

describe('filling in a record with a wizard (WIZ-5, WIZ-11, WIZ-12)', () => {
  const module = { ...leads, sections: SECTIONS.map((s, i) => ({ ...s, id: `x${i}` })) } as unknown as ModuleDef;

  it('checks each screen on Next, keeps values, and creates the record on the last screen', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    wrap(<RecordWizardDialog module={module} wizard={MINE} open onClose={() => {}} onSaved={onSaved} />);
    const dlg = await screen.findByRole('dialog', { name: 'New lead' });
    expect(within(dlg).getByRole('heading', { name: 'Person' })).toBeInTheDocument();
    await user.click(within(dlg).getByRole('button', { name: 'Next' }));
    expect(await within(dlg).findByText('Last Name is required')).toBeInTheDocument();
    await user.type(within(dlg).getByLabelText(/Last Name/), 'Wizard');
    await user.click(within(dlg).getByRole('button', { name: 'Next' }));
    expect(await within(dlg).findByRole('heading', { name: 'Company' })).toBeInTheDocument();
    expect(within(dlg).getByText('About the company')).toBeInTheDocument();
    // a custom button that goes back to the first screen, values kept
    await user.click(within(dlg).getByRole('button', { name: 'Start over' }));
    expect(within(dlg).getByLabelText(/Last Name/)).toHaveValue('Wizard');
    await user.click(within(dlg).getByRole('button', { name: 'Next' }));
    await user.type(await within(dlg).findByLabelText(/Company Name/), 'Oz Ltd');
    await user.click(within(dlg).getByRole('button', { name: 'Finish' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const body = requests.find((r) => r.method === 'post' && r.url === '/leads')!.body as Record<string, unknown>;
    expect(body).toMatchObject({ lastName: 'Wizard', company: 'Oz Ltd' });
  });

  it('saves a draft without the required checks', async () => {
    const user = userEvent.setup();
    wrap(<RecordWizardDialog module={module} wizard={MINE} open onClose={() => {}} />);
    const dlg = await screen.findByRole('dialog', { name: 'New lead' });
    await user.type(within(dlg).getByLabelText(/First Name/), 'Wanda');
    await user.click(within(dlg).getByRole('button', { name: 'Save as draft' }));
    await waitFor(() => expect(requests.some((r) => r.method === 'post' && r.url === '/wizard-drafts')).toBe(true));
    expect(requests.find((r) => r.url === '/wizard-drafts' && r.method === 'post')!.body).toMatchObject({ module: 'leads', wizardId: 'w1', screenId: 's1', values: expect.objectContaining({ firstName: 'Wanda' }) });
  });

  it('saves nothing in preview', async () => {
    const user = userEvent.setup();
    wrap(<RecordWizardDialog module={module} wizard={MINE} open preview onClose={() => {}} />);
    const dlg = await screen.findByRole('dialog', { name: /New lead/ });
    await user.type(within(dlg).getByLabelText(/Last Name/), 'Preview');
    await user.click(within(dlg).getByRole('button', { name: 'Next' }));
    await user.click(await within(dlg).findByRole('button', { name: 'Finish' }));
    expect(requests.some((r) => r.method === 'post')).toBe(false);
  });

  it('lists drafts to resume or delete', async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    wrap(<DraftsDialog module={leads} open onClose={() => {}} onResume={onResume} />);
    const list = await screen.findByRole('list', { name: 'Drafts' });
    expect(within(list).getByText('Wanda Wizard')).toBeInTheDocument();
    await user.click(within(list).getByRole('button', { name: 'Resume Wanda Wizard' }));
    expect(onResume).toHaveBeenCalledWith(expect.objectContaining({ id: 'd1' }));
  });
});
