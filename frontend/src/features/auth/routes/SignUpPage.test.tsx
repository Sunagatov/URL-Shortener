import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import * as profileApi from '@/shared/api/profileApi';
import * as authApi from '@/features/auth/api/authApi';
import SignInPage from '@/features/auth/routes/SignInPage';
import SignUpPage from '@/features/auth/routes/SignUpPage';

const login = vi.fn();

vi.mock('@/features/auth/api/authApi', () => ({
  signUp: vi.fn(),
}));

vi.mock('@/shared/api/profileApi', () => ({
  getUserProfile: vi.fn(),
}));

vi.mock('@/shared/auth/useAuth', () => ({
  useAuth: () => ({
    login,
    updateUser: vi.fn(),
    isAuthenticated: false,
    user: null,
    logout: vi.fn(),
  }),
}));

vi.mock('@/shared/api/useApi', () => ({
  useApi: () => ({
    execute: async (apiCall: () => Promise<unknown>) => apiCall(),
    loading: false,
    error: null,
    data: null,
    reset: vi.fn(),
  }),
}));

const mockSignUp = vi.mocked(authApi.signUp);
const mockGetUserProfile = vi.mocked(profileApi.getUserProfile);

const renderSignUp = () =>
  render(
    <MemoryRouter>
      <SignUpPage />
    </MemoryRouter>
  );

const renderAuthRoutes = (initialPath: '/signin' | '/signup', state?: unknown) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: initialPath, state }]}>
      <Routes>
        <Route path="/signin" element={<SignInPage />} />
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="/verify-email" element={<div>Verify Email Destination</div>} />
        <Route path="/" element={<div>Home Destination</div>} />
        <Route path="/account/profile" element={<div>Profile Destination</div>} />
      </Routes>
    </MemoryRouter>
  );

async function submitSignUp({ country = 'United States', age = '25' } = {}) {
  const user = userEvent.setup();
  const fill = async (label: RegExp, value: string) => {
    await user.click(screen.getByLabelText(label));
    await user.paste(value);
  };

  await fill(/first name/i, 'Test');
  await fill(/last name/i, 'User');
  await fill(/email address/i, 'test@example.com');
  await fill(/^password$/i, 'TestPassword123!');
  if (country) await fill(/country/i, country);
  await user.type(screen.getByLabelText(/age/i), age);
  await user.click(screen.getByRole('checkbox'));
  await user.click(screen.getByRole('button', { name: /create account/i }));
}

describe('SignUp', () => {
  beforeEach(() => {
    mockSignUp.mockResolvedValue({
      verificationRequired: true,
      email: 'test@example.com',
      expiresInSeconds: 600,
      resendAvailableInSeconds: 60,
      deliveryMode: 'log',
    });
    mockGetUserProfile.mockResolvedValue({
      email: 'test@example.com',
      firstName: 'Test',
      lastName: 'User',
      country: 'USA',
      age: 25,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('requires country before submission', async () => {
    renderSignUp();

    await submitSignUp({ country: '' });

    expect(await screen.findByText(/country is required/i)).toBeInTheDocument();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it('rejects ages outside the backend-supported range', async () => {
    renderSignUp();

    await submitSignUp({ age: '12' });

    expect(await screen.findByText(/age must be between 13 and 120/i)).toBeInTheDocument();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it('rejects country names with backend-invalid characters', async () => {
    renderSignUp();

    await submitSignUp({ country: 'USA123' });

    expect(await screen.findByText(/country contains invalid characters/i)).toBeInTheDocument();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it('submits country and numeric age in the signup payload', async () => {
    renderSignUp();

    await submitSignUp();

    await waitFor(() =>
      expect(mockSignUp).toHaveBeenCalledWith({
        firstName: 'Test',
        lastName: 'User',
        email: 'test@example.com',
        password: 'TestPassword123!',
        country: 'United States',
        age: 25,
      })
    );
  });

  it('redirects to email verification after successful sign-up', async () => {
    renderAuthRoutes('/signup', {
      from: {
        pathname: '/account/profile',
        search: '?tab=details',
        hash: '#top',
      },
    });

    await submitSignUp();

    expect(await screen.findByText('Verify Email Destination')).toBeInTheDocument();
  });

  it('keeps the sign-up flow intact when switching from sign-in to sign-up', async () => {
    renderAuthRoutes('/signin', {
      from: {
        pathname: '/account/profile',
        search: '?tab=details',
        hash: '#top',
      },
    });

    await userEvent.click(screen.getByRole('link', { name: /sign up for free/i }));
    await submitSignUp();

    expect(await screen.findByText('Verify Email Destination')).toBeInTheDocument();
  });

  it('completes authentication immediately when verification is disabled', async () => {
    mockSignUp.mockResolvedValueOnce({
      verificationRequired: false,
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    });

    renderAuthRoutes('/signup');

    await submitSignUp();

    expect(await screen.findByText('Home Destination')).toBeInTheDocument();
    await waitFor(() => expect(login).toHaveBeenCalled());
    await waitFor(() => expect(mockGetUserProfile).toHaveBeenCalled());
  });
});
