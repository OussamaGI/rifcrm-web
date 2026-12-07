/** Phase 7: the Settings page behind the gear button (UX-20). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router';
import { App } from '../App';
import { NotifierProvider } from '../components/Notifier';

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  const empty = { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } };
  return {
    ...actual,
    api: {
      get: async (url: string) => {
        if (url === '/notifications/unread-count') return { data: { count: 0 } };
        if (url === '/modules') return { data: { data: [] } };
        return { data: empty };
      },
      post: async () => ({ data: {} }),
    },
  };
});

const auth = vi.hoisted(() => ({ permissions: new Set<string>() }));
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', firstName: 'Mo', lastName: 'Test', email: 'mo@example.com', roles: [] },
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

describe('settings page', () => {
  it('opens Settings from the gear button; the side navigation has no administration links', async () => {
    auth.permissions = new Set(['users:read', 'automation:read', 'audit_logs:read']);
    renderAt('/');
    // jsdom is phone-sized, so the navigation is a drawer behind the menu button.
    await userEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    const nav = await screen.findByRole('navigation', { name: 'Main navigation' });
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(within(nav).queryByText('Administration')).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument());

    const gear = screen.getByRole('link', { name: 'Settings' });
    await userEvent.click(gear);
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/settings'));
    expect(await screen.findByRole('heading', { name: 'Settings', level: 1 })).toBeInTheDocument();
    // Only the sections this user may open, in their groups.
    expect(screen.getByRole('region', { name: 'People and access' })).toHaveTextContent('Users');
    expect(screen.queryByText('Roles & Permissions')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Customization' })).toHaveTextContent('Automation');
    expect(screen.queryByText('Modules & Fields')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Organization' })).toHaveTextContent('Audit Log');

    await userEvent.click(screen.getByRole('link', { name: /Audit Log/ }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/settings/audit-log'));
    const crumbs = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
    expect(within(crumbs).getByText('Audit Log')).toHaveAttribute('aria-current', 'page');
  });

  it('hides the gear button from users without administration access', () => {
    auth.permissions = new Set(['reports:read']);
    renderAt('/');
    expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
  });

  it('redirects the old addresses of administration pages, keeping the query', async () => {
    auth.permissions = new Set(['users:read']);
    renderAt('/users?search=ada');
    expect(await screen.findByRole('heading', { name: 'Users', level: 1 })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/settings/users?search=ada');
  });

  it('links deeper pages back to their section', async () => {
    auth.permissions = new Set(['automation:read']);
    renderAt('/settings/automation/workflows/new');
    const crumbs = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Automation' })).toHaveAttribute('href', '/settings/automation');
  });
});
