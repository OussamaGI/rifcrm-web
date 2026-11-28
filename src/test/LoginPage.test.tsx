import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { LoginPage } from '../pages/auth/LoginPage';
import { PasswordChecklist } from '../components/PasswordField';

let loginResult: () => Promise<void> = async () => undefined;
const calls: [string, string][] = [];
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    login: (email: string, password: string) => {
      calls.push([email, password]);
      return loginResult();
    },
  }),
}));

const renderLogin = () => render(<MemoryRouter><LoginPage /></MemoryRouter>);

describe('LoginPage', () => {
  beforeEach(() => {
    calls.length = 0;
    loginResult = async () => undefined;
  });

  it('validates input before calling the API', async () => {
    renderLogin();
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('submits normalised credentials', async () => {
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), '  me@acme.test ');
    await userEvent.type(screen.getByLabelText('Password'), 'Secret!123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(calls).toEqual([['me@acme.test', 'Secret!123']]));
  });

  it('shows server errors', async () => {
    loginResult = async () => {
      throw new Error('network down');
    };
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'me@acme.test');
    await userEvent.type(screen.getByLabelText('Password'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/something went wrong/i);
  });
});

describe('PasswordChecklist', () => {
  it('reflects which rules are met', () => {
    render(<PasswordChecklist value="abcdefgh" />);
    expect(screen.getByLabelText('Password requirements')).toBeInTheDocument();
    expect(screen.getAllByTestId('CheckCircleIcon')).toHaveLength(2); // length + lowercase
  });
});
