import httpClient from './httpClient';
import { getUserUrlsUpTo } from './urlMappingsApi';

vi.mock('./httpClient', () => ({ default: { get: vi.fn() } }));

describe('URL list pagination', () => {
  const records = Array.from({ length: 135 }, (_, index) => ({
    urlHash: String(index),
    shortUrl: `https://example.org/${index}`,
  }));

  beforeEach(() => {
    vi.mocked(httpClient.get)
      .mockReset()
      .mockImplementation(async (_, config) => {
        const { page, size } = config?.params as { page: number; size: number };
        return {
          data: {
            content: records.slice(page * size, (page + 1) * size),
            totalPages: Math.ceil(records.length / size),
          },
        };
      });
  });

  it('samples the first 120 distinct links across the API page boundary', async () => {
    const sample = await getUserUrlsUpTo(120);
    expect(sample.map(item => item.urlHash)).toEqual(
      records.slice(0, 120).map(item => item.urlHash)
    );
    expect(httpClient.get).toHaveBeenCalledTimes(2);
  });

  it('includes the final partial page in the complete list', async () => {
    expect((await getUserUrlsUpTo(Infinity)).map(item => item.urlHash)).toEqual(
      records.map(item => item.urlHash)
    );
    expect(httpClient.get).toHaveBeenCalledTimes(2);
  });

  it('does not fetch an empty sample', async () => {
    expect(await getUserUrlsUpTo(0)).toEqual([]);
    expect(httpClient.get).not.toHaveBeenCalled();
  });

  it('does not double-count a link pushed across a page boundary by a concurrent insertion', async () => {
    const row = (urlHash: string) => ({ urlHash, shortUrl: 'https://example.org/' + urlHash });
    vi.mocked(httpClient.get)
      .mockResolvedValueOnce({ data: { content: [row('a'), row('b')], totalPages: 2 } })
      .mockResolvedValueOnce({ data: { content: [row('b'), row('c')], totalPages: 3 } });
    expect((await getUserUrlsUpTo(Infinity)).map(item => item.urlHash)).toEqual(['a', 'b', 'c']);
    expect(httpClient.get).toHaveBeenCalledTimes(2);
  });

  it('stops fetching pages when the view is abandoned', async () => {
    const controller = new AbortController();
    vi.mocked(httpClient.get)
      .mockReset()
      .mockImplementationOnce(async () => {
        controller.abort();
        return {
          data: { content: [{ urlHash: 'a', shortUrl: 'https://example.org/a' }], totalPages: 10 },
        };
      });
    await expect(getUserUrlsUpTo(Infinity, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(httpClient.get).toHaveBeenCalledTimes(1);
  });
});
