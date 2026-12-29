import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { resendVerificationCode } from '@/features/auth/api/emailVerificationApi';
import VerifyEmailPage from './VerifyEmailPage';

vi.mock('@/features/auth/model/useCompleteAuth', () => ({ useCompleteAuth: () => vi.fn() }));
vi.mock('@/features/auth/api/emailVerificationApi', () => ({ resendVerificationCode: vi.fn() }));

it('shows expiry, blocks code entry during resend and uses the new challenge deadlines', async () => {
  vi.useFakeTimers();
  try {
    const email = 'test@example.com';
    const state = { email, expiresInSeconds: 5, resendAvailableInSeconds: 2 };
    let finishResend!: () => void;
    const pending = new Promise<void>(resolve => {
      finishResend = resolve;
    });
    vi.mocked(resendVerificationCode).mockReturnValue(
      pending.then(() => ({
        email,
        expiresInSeconds: 120,
        resendAvailableInSeconds: 30,
        deliveryMode: 'email',
      }))
    );
    render(
      <MemoryRouter initialEntries={[{ pathname: '/verify-email', state }]}>
        <VerifyEmailPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('button', { name: 'Resend in 2s' })).toBeDisabled();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText(/Code expired/)).toBeVisible();
    expect(resendVerificationCode).not.toHaveBeenCalled();

    const digit = screen.getByLabelText('Digit 1 of 6');
    fireEvent.click(screen.getByRole('button', { name: 'Resend code' }));
    expect(digit).toBeDisabled();
    await act(async () => finishResend());
    expect(digit).toBeEnabled();
    expect(screen.getByText(/Code expires in 2 minutes/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Resend in 30s' })).toBeDisabled();
  } finally {
    vi.useRealTimers();
  }
});
