import { startTransition, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getUserProfile } from '@/shared/api/profileApi';
import { storage } from '@/shared/auth/storage';
import type { AuthTokens } from '@/shared/auth/types';
import { useAuth } from '@/shared/auth/useAuth';

export function useCompleteAuth() {
  const { login, updateUser } = useAuth();
  const navigate = useNavigate();

  return useCallback(
    async (tokens: AuthTokens, destination: string, rememberMe = false) => {
      // Publish the session and leave the guest-only route in the same transition.
      startTransition(() => {
        login(tokens, null, rememberMe);
        navigate(destination, { replace: true });
      });

      try {
        const profile = await getUserProfile();
        if (storage.getAccessToken() === tokens.accessToken) {
          updateUser(profile);
        }
      } catch {
        // Profile loading is best-effort and does not block navigation.
      }
    },
    [login, navigate, updateUser]
  );
}
