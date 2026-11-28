import { AxiosError, AxiosHeaders } from 'axios';
import { logger } from '@/shared/lib/logger';

describe('logger', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('does not crash on circular data', () => {
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const circular: { name: string; self?: unknown } = { name: 'loop' };
    circular.self = circular;

    expect(() => {
      logger.warn('circular.payload', circular);
    }).not.toThrow();

    expect(consoleWarn).toHaveBeenCalled();
  });

  it('uses sendBeacon for warn and error logs when available', () => {
    const sendBeacon = vi.fn(() => true);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    Object.defineProperty(window.navigator, 'sendBeacon', {
      configurable: true,
      value: sendBeacon,
    });

    logger.error('frontend.runtime.window_error', {
      message: 'Broken',
    });

    expect(consoleError).toHaveBeenCalled();
    expect(sendBeacon).toHaveBeenCalledTimes(1);
  });

  it('falls back to fetch when sendBeacon is unavailable', async () => {
    Object.defineProperty(window.navigator, 'sendBeacon', {
      configurable: true,
      value: undefined,
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchSpy = vi.fn(() => Promise.resolve(new Response(null, { status: 202 })));
    vi.stubGlobal('fetch', fetchSpy);

    logger.warn('frontend.api.request_failed', {
      status: 500,
    });
    await Promise.resolve();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps Axios request configuration out of console and remote diagnostics', () => {
    Object.defineProperty(window.navigator, 'sendBeacon', {
      configurable: true,
      value: undefined,
    });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', fetchSpy);
    const error = new AxiosError('Request failed', 'ERR_BAD_REQUEST', {
      headers: new AxiosHeaders({ Authorization: 'fixture-authorization' }),
      data: JSON.stringify({ refreshToken: 'fixture-token' }),
    });
    error.status = 401;

    logger.error('frontend.auth.refresh_failed', { error });

    const expectedContext = { error: { name: 'AxiosError', status: 401 } };
    expect(consoleError).toHaveBeenCalledWith(expect.any(String), expectedContext);
    const [, init] = fetchSpy.mock.calls[0];
    expect(JSON.parse(String(init?.body)).context).toEqual(expectedContext);
  });
});
