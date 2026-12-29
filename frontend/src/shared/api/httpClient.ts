import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import {
  CLIENT_TRACE_ID_HEADER,
  defaultHttpClientConfig,
  isAuthRequest,
} from '@/shared/api/httpClientConfig';
import {
  refreshAccessTokenForRequest,
  refreshFailedSession,
  type RetryableRequestConfig,
} from '@/shared/api/httpClientRefresh';
import { storage } from '@/shared/auth/storage';
import { loggerSessionId } from '@/shared/lib/logger';

const rawAxios = axios.create(defaultHttpClientConfig);
const axiosInstance = axios.create(defaultHttpClientConfig);

// Keep the session snapshot out of HTTP headers, serialized errors and telemetry.
const requestSessions = new WeakMap<InternalAxiosRequestConfig, string | null>();

function attachTrace(config: InternalAxiosRequestConfig) {
  config.headers[CLIENT_TRACE_ID_HEADER] = loggerSessionId;
  return config;
}

function sessionChanged(config: InternalAxiosRequestConfig) {
  return requestSessions.has(config) && requestSessions.get(config) !== storage.getRefreshToken();
}

rawAxios.interceptors.request.use(attachTrace);

axiosInstance.interceptors.request.use(
  config => {
    if (!isAuthRequest(config.url)) {
      requestSessions.set(config, storage.getRefreshToken());
      const accessToken = storage.getAccessToken();
      if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return attachTrace(config);
  },
  error => {
    throw error;
  },
  // Capture credentials at dispatch, including when retrying a refreshed request.
  { synchronous: true }
);

axiosInstance.interceptors.response.use(
  response => {
    if (sessionChanged(response.config)) throw new Error('Session changed during request');
    return response;
  },
  async (error: AxiosError) => {
    const request = error.config as RetryableRequestConfig | undefined;
    if (
      !request ||
      error.response?.status !== 401 ||
      request._retry ||
      isAuthRequest(request.url) ||
      sessionChanged(request)
    ) {
      throw error;
    }

    if (!storage.getRefreshToken()) {
      refreshFailedSession(request.url, error, null);
      throw error;
    }

    return refreshAccessTokenForRequest(axiosInstance, rawAxios, request);
  }
);

export default axiosInstance;
