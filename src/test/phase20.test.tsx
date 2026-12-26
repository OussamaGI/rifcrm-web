/** Phase 20: the redesigned Settings page (UX-21). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import { NotifierProvider } from '../components/Notifier';

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        if (url === '/notifications/unread-count') return { data: { count: 0 } };
        if (url === '/modules') return { data: { data: [] } };
        return { data: { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } } };
      },
      post: async () => ({ data: {} }),
    },
  };
});

const auth = vi.hoisted(() => ({ can: (_: string): boolean => true }));
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', firstName: 'Mo', lastName: 'Test', email: 'mo@example.com', roles: [] },
    initializing: false,
    can: (p: string) => auth.can(p),
    logout: async () => {},
  }),
}));

function renderAt(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NotifierProvider>
        <MemoryRouter initialEntries={[path]}><App /></MemoryRouter>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

const mainNav = () => screen.queryByRole('navigation', { name: 'Main navigation' });
const settingsNav = () => screen.findByRole('navigation', { name: 'Settings navigation' });

describe('settings page redesign', () => {
  // Desktop: every min-width query matches.
  beforeEach(() => {
    auth.can = () => true;
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('min-width'), media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('shows one card per group, each listing links to its pages', async () => {
    renderAt('/settings');
    expect(await screen.findByRole('heading', { name: 'Settings', level: 1 })).toBeInTheDocument();
    const links = (group: string) => within(screen.getByRole('region', { name: group })).getAllByRole('link').map((l) => l.getAttribute('href'));
    expect(links('People and access')).toEqual(['/settings/users', '/settings/roles', '/settings/hierarchy']);
    expect(links('Customization')).toEqual(['/settings/modules', '/settings/blueprints', '/settings/wizards', '/settings/layout-rules', '/settings/validation-rules', '/settings/automation']);
    expect(links('Integrations')).toEqual(['/settings/api-apps', '/settings/webhooks', '/settings/functions']);
    expect(links('Organization')).toEqual(['/settings/organization', '/settings/audit-log']);
  });

  it('has no card for a group without pages the user can open', async () => {
    auth.can = (p) => p === 'users:read';
    renderAt('/settings');
    expect(await screen.findByRole('region', { name: 'People and access' })).toBeInTheDocument();
    expect(screen.getAllByRole('region')).toHaveLength(1);
  });

  it('shows a page description on keyboard focus', async () => {
    renderAt('/settings');
    const users = within(await screen.findByRole('region', { name: 'People and access' })).getByRole('link', { name: 'Users' });
    while (document.activeElement !== users) {
      await userEvent.tab();
      if (document.activeElement === document.body) throw new Error('Users link is not reachable by keyboard');
    }
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Invite teammates');
  });

  it('has the Settings navigation on the Settings page and the pages under it, and the CRM navigation elsewhere', async () => {
    renderAt('/settings');
    await screen.findByRole('heading', { name: 'Settings', level: 1 });
    const nav = await settingsNav();
    // One search only: the one in the side navigation.
    expect(screen.getAllByRole('textbox', { name: 'Search settings' })).toHaveLength(1);
    expect(within(nav).getByRole('textbox', { name: 'Search settings' })).toBeInTheDocument();
    expect(mainNav()).not.toBeInTheDocument();

    await userEvent.click(within(nav).getByRole('link', { name: 'Users' }));
    expect(await screen.findByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    expect(await settingsNav()).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Back to CRM' }));
    await waitFor(() => expect(mainNav()).toBeInTheDocument());
    expect(screen.queryByRole('navigation', { name: 'Settings navigation' })).not.toBeInTheDocument();
  });

  it('lists every page by group in the Settings navigation, marks the current one and leads back to the CRM', async () => {
    renderAt('/settings/webhooks');
    const nav = await settingsNav();
    expect(within(nav).getAllByRole('list').map((l) => l.getAttribute('aria-label')).filter(Boolean)).toEqual(['People and access', 'Customization', 'Integrations', 'Organization']);
    expect(within(nav).getByRole('link', { name: 'Webhooks' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Back to CRM' })).toHaveAttribute('href', '/');
  });

  it('searches pages and the features inside them', async () => {
    renderAt('/settings/users');
    const nav = await settingsNav();
    const box = within(nav).getByRole('textbox', { name: 'Search settings' });
    await userEvent.type(box, 'Email templ');
    expect(within(nav).getByRole('link', { name: 'Email templates' })).toHaveAttribute('href', '/settings/automation?tab=templates');
    expect(within(nav).getByRole('link', { name: 'Automation' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Webhooks' })).not.toBeInTheDocument();

    await userEvent.clear(box);
    await userEvent.type(box, 'zzz');
    expect(within(nav).getByRole('status')).toHaveTextContent('No settings match “zzz”.');
    await userEvent.keyboard('{Escape}');
    expect(box).toHaveValue('');
    expect(within(nav).getByRole('link', { name: 'Webhooks' })).toBeInTheDocument();

    // Enter opens the matching feature, although the page's description matches too.
    await userEvent.type(box, 'email templ{Enter}');
    expect(await screen.findByRole('tab', { name: 'Email templates' })).toHaveAttribute('aria-selected', 'true');
    expect(box).toHaveValue('');

    await userEvent.type(box, 'audit{Enter}');
    expect(await screen.findByRole('heading', { name: 'Audit log', level: 1 })).toBeInTheDocument();
  });

  it('never finds a page the user cannot open', async () => {
    auth.can = (p) => p === 'users:read';
    renderAt('/settings/users');
    const nav = await settingsNav();
    await userEvent.type(within(nav).getByRole('textbox', { name: 'Search settings' }), 'webhooks');
    expect(within(nav).getByRole('status')).toHaveTextContent('No settings match');
  });

  it('creates any category of function from Settings → Functions', async () => {
    renderAt('/settings/functions');
    expect(await screen.findByRole('heading', { name: 'Functions', level: 1 })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'New function' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual(['automation', 'scheduled', 'api']);
  });

  it('has the search above the cards on phones, where the navigation is behind the menu button', async () => {
    vi.unstubAllGlobals(); // jsdom without matchMedia is phone-sized
    renderAt('/settings');
    const box = await screen.findByRole('textbox', { name: 'Search settings' });
    await userEvent.type(box, 'email templ');
    expect(screen.getAllByRole('region')).toHaveLength(1);
    expect(within(screen.getByRole('region', { name: 'Customization' })).getByRole('link', { name: 'Email templates' })).toHaveAttribute('href', '/settings/automation?tab=templates');

    await userEvent.clear(box);
    await userEvent.type(box, 'zzz');
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(screen.getByText('No settings match “zzz”.')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.getAllByRole('region')).toHaveLength(4);

    await userEvent.type(box, 'audit{Enter}');
    expect(await screen.findByRole('heading', { name: 'Audit log', level: 1 })).toBeInTheDocument();
  });
});
