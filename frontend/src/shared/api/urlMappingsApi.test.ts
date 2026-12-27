import httpClient from './httpClient';
import { getAllUserUrls, getUserUrlsUpTo } from './urlMappingsApi';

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
    expect((await getAllUserUrls()).map(item => item.urlHash)).toEqual(
      records.map(item => item.urlHash)
    );
    expect(httpClient.get).toHaveBeenCalledTimes(2);
  });

  it('does not fetch an empty sample', async () => {
    expect(await getUserUrlsUpTo(0)).toEqual([]);
    expect(httpClient.get).not.toHaveBeenCalled();
  });
});
