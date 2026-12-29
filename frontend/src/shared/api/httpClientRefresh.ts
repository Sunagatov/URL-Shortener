import type { AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import type { AuthTokens } from '@/shared/auth/types';
import { storage } from '@/shared/auth/storage';
import { endpoints } from '@/shared/api/endpoints';
import { redirectToSignIn } from '@/shared/lib/authRedirect';
import { logger } from '@/shared/lib/logger';
import { getApiErrorStatus } from '@/shared/lib/apiErrors';

type RefreshedTokens = Pick<AuthTokens, 'accessToken'> & { refreshToken?: string };

export type RetryableRequestConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
};

const refreshTokenRequests = new Map<string, Promise<RefreshedTokens>>();

export function refreshFailedSession(
  path?: string,
  error?: unknown,
  expectedRefreshToken?: string | null
) {
  if (expectedRefreshToken !== undefined && storage.getRefreshToken() !== expectedRefreshToken)
    return;
  if (error) {
    logger.error('frontend.auth.refresh_failed', {
      error: error instanceof Error ? error : new Error('Token refresh failed'),
      path,
    });
  }

  storage.clearAll();
  redirectToSignIn();
}

export async function refreshAccessTokenForRequest(
  axiosInstance: AxiosInstance,
  rawAxios: AxiosInstance,
  originalRequest: RetryableRequestConfig
) {
  const refreshToken = storage.getRefreshToken();

  if (!refreshToken) throw new Error('Session changed before refreshing');

  originalRequest._retry = true;
  logger.warn('frontend.auth.access_token_expired', {
    path: originalRequest.url,
    status: 401,
  });

  // Only the refresh endpoint can establish that the session is invalid.
  // A failed replay (for example, an edit conflict) belongs to the caller.
  let tokens: RefreshedTokens;
  try {
    tokens = await refreshTokens(rawAxios, refreshToken);
  } catch (error) {
    const status = getApiErrorStatus(error);
    if (status === 401 || status === 404) {
      refreshFailedSession(originalRequest.url, error, refreshToken);
    }
    throw error;
  }
  const { accessToken: newAccessToken, refreshToken: newRefreshToken } = tokens;

  const currentRefreshToken = storage.getRefreshToken();
  if (
    currentRefreshToken !== refreshToken &&
    (!newRefreshToken || currentRefreshToken !== newRefreshToken)
  )
    throw new Error('Session changed while refreshing');

  if (!newAccessToken) {
    logger.error('frontend.auth.refresh_missing_access_token', {
      path: originalRequest.url,
    });
    refreshFailedSession(originalRequest.url, undefined, refreshToken);
    throw new Error('Refresh endpoint did not return a new access token');
  }

  storage.setAccessToken(newAccessToken);

  if (newRefreshToken) {
    storage.setRefreshToken(newRefreshToken);
  }

  if (originalRequest.headers) {
    originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
  }

  logger.info('frontend.auth.refresh_succeeded', {
    path: originalRequest.url,
  });

  return axiosInstance(originalRequest);
}

function refreshTokens(rawAxios: AxiosInstance, refreshToken: string): Promise<RefreshedTokens> {
  const pending = refreshTokenRequests.get(refreshToken);
  if (pending) return pending;
  const request = rawAxios
    .post<RefreshedTokens>(endpoints.auth.refresh, { refreshToken })
    .then(response => response.data)
    .finally(() => {
      refreshTokenRequests.delete(refreshToken);
    });

  refreshTokenRequests.set(refreshToken, request);
  return request;
}
