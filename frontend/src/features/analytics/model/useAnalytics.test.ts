import { act, renderHook, waitFor } from '@testing-library/react';
import httpClient from '@/shared/api/httpClient';
import { useAnalytics } from './useAnalytics';

vi.mock('@/shared/api/httpClient', () => ({ default: { get: vi.fn() } }));

describe('analytics requests', () => {
  beforeEach(() => vi.resetAllMocks());

  it('keeps the newest filter results when an older request finishes later', async () => {
    let complete!: (value: unknown) => void;
    const slow = new Promise(resolve => {
      complete = resolve;
    });
    vi.mocked(httpClient.get).mockImplementation(async (url, config) => {
      const { eventType } = config?.params as { eventType?: string };
      if (url.endsWith('/summary') && !eventType) return slow;
      return { data: { filters: { eventType } } };
    });
    const { result } = renderHook(() => useAnalytics());
    const first = vi.mocked(httpClient.get).mock.calls[0][1];
    act(() => result.current.setEventType('QR_SCAN'));
    await waitFor(() => expect(result.current.report?.summary.filters.eventType).toBe('QR_SCAN'));
    await act(async () => complete({ data: { filters: { eventType: null } } }));
    expect(result.current.report?.summary.filters.eventType).toBe('QR_SCAN');
    expect(first?.signal?.aborted).toBe(true);
  });

  it('cancels unfinished link panels on failure and supports a clean retry', async () => {
    vi.mocked(httpClient.get)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ data: { urlHash: 'one' } });
    const { result } = renderHook(() => useAnalytics('one'));
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(httpClient.get).toHaveBeenCalledTimes(7);
    expect(
      vi
        .mocked(httpClient.get)
        .mock.calls.every(
          ([url, config]) =>
            url.startsWith('/api/v1/urls/one/analytics/') && config?.signal?.aborted
        )
    ).toBe(true);
    act(() => {
      result.current.refresh();
    });
    await waitFor(() => expect(result.current.report?.summary.urlHash).toBe('one'));
    expect(result.current.error).toBeNull();
  });
});
