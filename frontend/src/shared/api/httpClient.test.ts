import type { InternalAxiosRequestConfig } from 'axios';
import { endpoints } from '@/shared/api/endpoints';
import { STORAGE_KEYS } from '@/shared/auth/storage';

const CLIENT_TRACE_ID = 'trace-id-123';

type InterceptorPair = {
  fulfilled?: (value: unknown) => unknown;
  rejected?: (value: unknown) => unknown;
};

type MockAxiosInstance = ReturnType<typeof vi.fn> & {
  interceptors: {
    request: { use: ReturnType<typeof vi.fn> };
    response: { use: ReturnType<typeof vi.fn> };
  };
  post: ReturnType<typeof vi.fn>;
};

const createMockAxiosInstance = () => {
  const requestInterceptor: InterceptorPair = {};
  const responseInterceptor: InterceptorPair = {};
  const instance = vi.fn((config: InternalAxiosRequestConfig) =>
    Promise.resolve({ config })
  ) as MockAxiosInstance;

  instance.interceptors = {
    request: {
      use: vi.fn((fulfilled, rejected) => {
        requestInterceptor.fulfilled = fulfilled;
        requestInterceptor.rejected = rejected;
      }),
    },
    response: {
      use: vi.fn((fulfilled, rejected) => {
        responseInterceptor.fulfilled = fulfilled;
        responseInterceptor.rejected = rejected;
      }),
    },
  };
  instance.post = vi.fn();

  return { instance, requestInterceptor, responseInterceptor };
};

describe('httpClient auth interceptors', () => {
  const loadHttpClient = async () => {
    vi.resetModules();
    localStorage.clear();
    vi.stubGlobal('crypto', {
      randomUUID: vi.fn(() => CLIENT_TRACE_ID),
    });

    const raw = createMockAxiosInstance();
    const api = createMockAxiosInstance();
    const create = vi.fn().mockReturnValueOnce(raw.instance).mockReturnValueOnce(api.instance);

    vi.doMock('axios', () => ({
      default: { create },
    }));

    const module = await import('@/shared/api/httpClient');

    return {
      axiosInstance: module.default as unknown as MockAxiosInstance,
      raw,
      api,
      create,
    };
  };

  afterEach(() => {
    vi.doUnmock('axios');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('does not attach Authorization to auth endpoints', async () => {
    const { api } = await loadHttpClient();
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'access-token');

    for (const url of [endpoints.auth.signIn, endpoints.auth.signUp, endpoints.auth.refresh]) {
      const config = api.requestInterceptor.fulfilled?.({
        url,
        headers: {},
      }) as InternalAxiosRequestConfig;

      expect(config.headers.Authorization).toBeUndefined();
      expect(config.headers['X-Trace-ID']).toBe(CLIENT_TRACE_ID);
    }
  });

  it('attaches Authorization to protected endpoints', async () => {
    const { api } = await loadHttpClient();
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'access-token');

    const config = api.requestInterceptor.fulfilled?.({
      url: endpoints.urls.list,
      headers: {},
    }) as InternalAxiosRequestConfig;

    expect(config.headers.Authorization).toBe('Bearer access-token');
    expect(config.headers['X-Trace-ID']).toBe(CLIENT_TRACE_ID);
  });

  it('attaches trace header to raw refresh client requests', async () => {
    const { raw } = await loadHttpClient();

    const config = raw.requestInterceptor.fulfilled?.({
      url: endpoints.auth.refresh,
      headers: {},
    }) as InternalAxiosRequestConfig;

    expect(config.headers['X-Trace-ID']).toBe(CLIENT_TRACE_ID);
  });

  it('does not refresh when an auth endpoint returns 401', async () => {
    const { raw, api } = await loadHttpClient();
    localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, 'refresh-token');

    await expect(
      api.responseInterceptor.rejected?.({
        config: { url: endpoints.auth.signIn, headers: {} },
        response: { status: 401 },
      })
    ).rejects.toMatchObject({ response: { status: 401 } });

    expect(raw.instance.post).not.toHaveBeenCalled();
  });

  it('clears session and redirects when a protected endpoint returns 401 without a refresh token', async () => {
    const { raw, api } = await loadHttpClient();
    const replace = vi.fn();
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'access-token');
    window.history.pushState({}, '', '/account/profile');
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...window.location,
        pathname: '/account/profile',
        replace,
      },
    });

    await expect(
      api.responseInterceptor.rejected?.({
        config: { url: endpoints.user.profile, headers: {} },
        response: { status: 401 },
      })
    ).rejects.toMatchObject({ response: { status: 401 } });

    expect(raw.instance.post).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN)).toBeNull();
    expect(replace).toHaveBeenCalledWith('/signin');
  });

  it('refreshes, stores rotated tokens, and retries protected requests once', async () => {
    const { axiosInstance, raw, api } = await loadHttpClient();
    localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, 'old-refresh-token');
    raw.instance.post.mockResolvedValue({
      data: {
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
      },
    });

    const originalRequest = {
      url: endpoints.urls.list,
      headers: {},
    };

    await api.responseInterceptor.rejected?.({
      config: originalRequest,
      response: { status: 401 },
    });

    expect(raw.instance.post).toHaveBeenCalledWith(endpoints.auth.refresh, {
      refreshToken: 'old-refresh-token',
    });
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('new-access-token');
    expect(localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN)).toBe('new-refresh-token');
    expect((originalRequest.headers as Record<string, string>).Authorization).toBe(
      'Bearer new-access-token'
    );
    expect(axiosInstance).toHaveBeenCalledTimes(1);
    expect(axiosInstance).toHaveBeenCalledWith(originalRequest);
  });

  it('shares one refresh request across concurrent protected 401 responses', async () => {
    const { axiosInstance, raw, api } = await loadHttpClient();
    localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, 'old-refresh-token');

    let resolveRefresh: (value: {
      data: { accessToken: string; refreshToken: string };
    }) => void = () => {};
    raw.instance.post.mockReturnValue(
      new Promise(resolve => {
        resolveRefresh = resolve;
      })
    );

    const firstRequest = {
      url: endpoints.urls.list,
      headers: {},
    };
    const secondRequest = {
      url: endpoints.user.profile,
      headers: {},
    };

    const firstRetry = api.responseInterceptor.rejected?.({
      config: firstRequest,
      response: { status: 401 },
    });
    const secondRetry = api.responseInterceptor.rejected?.({
      config: secondRequest,
      response: { status: 401 },
    });

    expect(raw.instance.post).toHaveBeenCalledTimes(1);

    resolveRefresh({
      data: {
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
      },
    });

    await Promise.all([firstRetry, secondRetry]);

    expect(raw.instance.post).toHaveBeenCalledWith(endpoints.auth.refresh, {
      refreshToken: 'old-refresh-token',
    });
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('new-access-token');
    expect(localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN)).toBe('new-refresh-token');
    expect((firstRequest.headers as Record<string, string>).Authorization).toBe(
      'Bearer new-access-token'
    );
    expect((secondRequest.headers as Record<string, string>).Authorization).toBe(
      'Bearer new-access-token'
    );
    expect(axiosInstance).toHaveBeenCalledTimes(2);
    expect(axiosInstance).toHaveBeenCalledWith(firstRequest);
    expect(axiosInstance).toHaveBeenCalledWith(secondRequest);
  });

  it.each([401, 404])(
    'redirects to sign-in when refresh rejects the session with %i',
    async status => {
      const { raw, api } = await loadHttpClient();
      const replace = vi.fn();
      localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'access-token');
      localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, 'refresh-token');
      raw.instance.post.mockRejectedValue(
        Object.assign(new Error('refresh failed'), { response: { status } })
      );
      window.history.pushState({}, '', '/account/security');
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: {
          ...window.location,
          pathname: '/account/security',
          replace,
        },
      });

      await expect(
        api.responseInterceptor.rejected?.({
          config: { url: endpoints.urls.list, headers: {} },
          response: { status: 401 },
        })
      ).rejects.toThrow('refresh failed');

      expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
      expect(localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN)).toBeNull();
      expect(replace).toHaveBeenCalledWith('/signin');
    }
  );

  it('never retries an earlier account’s write under a replacement login', async () => {
    const { raw, api } = await loadHttpClient();
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'previous-access');
    localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, 'previous-refresh');
    const config = api.requestInterceptor.fulfilled?.({
      url: endpoints.user.profile,
      method: 'put',
      headers: {},
    });
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'current-access');
    localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, 'current-refresh');
    const unauthorized = { config, response: { status: 401 } };

    await expect(api.responseInterceptor.rejected?.(unauthorized)).rejects.toBe(unauthorized);
    expect(() => api.responseInterceptor.fulfilled?.({ config })).toThrow('Session changed');
    expect(raw.instance.post).not.toHaveBeenCalled();
    expect(api.instance).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN)).toBe('current-refresh');
  });

  it('keeps the refreshed session if the retried operation fails', async () => {
    const { raw, api } = await loadHttpClient();
    localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, 'same-refresh');
    raw.instance.post.mockResolvedValue({ data: { accessToken: 'fresh-access' } });
    const conflict = { response: { status: 409 } };
    api.instance.mockRejectedValueOnce(conflict);
    const config = api.requestInterceptor.fulfilled?.({ url: endpoints.urls.list, headers: {} });

    await expect(
      api.responseInterceptor.rejected?.({ config, response: { status: 401 } })
    ).rejects.toBe(conflict);
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('fresh-access');
    expect(localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN)).toBe('same-refresh');
  });

  it.each([undefined, 429, 503])(
    'preserves credentials when refresh fails temporarily (%s)',
    async status => {
      const { raw, api } = await loadHttpClient();
      localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, 'valid-refresh');
      const failure = status ? { response: { status } } : new Error('offline');
      raw.instance.post.mockRejectedValue(failure);
      const config = api.requestInterceptor.fulfilled?.({ url: endpoints.urls.list, headers: {} });

      await expect(
        api.responseInterceptor.rejected?.({ config, response: { status: 401 } })
      ).rejects.toBe(failure);
      expect(api.instance).not.toHaveBeenCalled();
      expect(localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN)).toBe('valid-refresh');
    }
  );
});
