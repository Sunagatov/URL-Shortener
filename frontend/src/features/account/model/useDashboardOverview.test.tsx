import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDashboardOverview } from './useDashboardOverview';
import { getUserUrlsUpTo } from '@/shared/api/urlMappingsApi';
import { ToastProvider } from '@/shared/ui/Toast';

vi.mock('@/shared/api/urlMappingsApi', () => ({ getUserUrlsUpTo: vi.fn() }));

describe('dashboard error recovery', () => {
  afterEach(() => vi.clearAllMocks());

  it('shows the sample boundary instead of claiming account-wide totals', async () => {
    const mapping = {
      shortUrl: 'https://example.org/short',
      originalUrl: 'https://example.org/long',
      clickCount: 2,
      qrScanCount: 0,
      createdAt: '2026-01-01T00:00:00Z',
      expirationDate: '2027-01-01T00:00:00Z',
    };
    vi.mocked(getUserUrlsUpTo).mockResolvedValue(
      Array.from({ length: 120 }, (_, index) => ({ ...mapping, urlHash: String(index) }))
    );
    const { result } = renderHook(useDashboardOverview, { wrapper: ToastProvider });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.stats[0]).toMatchObject({
      value: '120',
      changeLabel: 'Latest 120 links',
    });
    expect(result.current.stats[1].value).toBe('240');
  });

  it('does not refetch when an error toast appears or is dismissed', async () => {
    vi.mocked(getUserUrlsUpTo).mockRejectedValue(new Error('Network Error'));
    const { result } = renderHook(useDashboardOverview, { wrapper: ToastProvider });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBe('Network Error');
    expect(getUserUrlsUpTo).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText('Network Error')).toHaveLength(1);

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull());
    expect(getUserUrlsUpTo).toHaveBeenCalledTimes(1);

    vi.mocked(getUserUrlsUpTo).mockResolvedValue([]);
    await act(() => result.current.refetch());
    expect(result.current.error).toBeNull();
    expect(getUserUrlsUpTo).toHaveBeenCalledTimes(2);
  });
});

it('ignores a superseded request and reports disabled links without losing their history', async () => {
  let rejectOld!: (reason: Error) => void;
  vi.mocked(getUserUrlsUpTo)
    .mockReset()
    .mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectOld = reject;
        })
    )
    .mockResolvedValueOnce([
      {
        urlHash: 'blocked',
        shortUrl: 'https://example.org/blocked',
        originalUrl: 'https://example.com/article',
        disabled: true,
        createdAt: '2026-01-01T00:00:00Z',
        expirationDate: '2027-01-01T00:00:00Z',
        clickCount: 3,
        qrScanCount: 0,
      },
    ]);
  const { result } = renderHook(useDashboardOverview, { wrapper: ToastProvider });
  const signal = vi.mocked(getUserUrlsUpTo).mock.calls[0][1];
  await act(() => result.current.refetch());
  expect(signal?.aborted).toBe(true);
  await act(async () => rejectOld(new Error('stale')));
  expect(result.current.error).toBeNull();
  expect(result.current.activity[0].secondary).toBe('Disabled');
  expect(result.current.recentUrls[0]).toMatchObject({ disabled: true, clickCount: 3 });
});
