import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthRoute } from '@/features/auth/routes/AuthRoute';
import { AuthProvider } from '@/shared/auth/AuthProvider';
import { storage, STORAGE_KEYS } from '@/shared/auth/storage';

describe('account state across tabs', () => {
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it.each(['storage', 'pageshow', 'focus'])(
    'discards an old account draft on %s after a new login',
    event => {
      storage.setTokens({ accessToken: 'old', refreshToken: 'first' }, true);
      render(
        <MemoryRouter>
          <AuthProvider>
            <AuthRoute access="protected">
              <input aria-label="Destination" />
            </AuthRoute>
          </AuthProvider>
        </MemoryRouter>
      );
      const input = () => screen.getByLabelText('Destination');
      fireEvent.change(input(), { target: { value: 'private draft' } });

      // Updating only an access token is the same session.
      localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'refreshed');
      act(() => {
        window.dispatchEvent(new Event(event));
      });
      expect(input()).toHaveValue('private draft');

      localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'new');
      localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, 'second');
      act(() => {
        window.dispatchEvent(new Event(event));
      });
      expect(input()).toHaveValue('');
    }
  );
});
