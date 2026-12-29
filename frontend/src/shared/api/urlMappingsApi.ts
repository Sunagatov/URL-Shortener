import httpClient from '@/shared/api/httpClient';
import { endpoints } from '@/shared/api/endpoints';
import { normalizeShortUrl } from '@/shared/lib/urlMappings';

export interface UrlMapping {
  urlHash: string;
  shortUrl: string;
  originalUrl: string;
  clickCount: number;
  qrScanCount: number;
  createdAt: string;
  expirationDate: string;
  disabled?: boolean;
  disabledReason?: string | null;
  disabledAt?: string | null;
  safetyInterstitialRequired?: boolean;
  safetyInterstitialReason?: string | null;
}

export interface PaginatedResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface CreateUrlRequest {
  originalUrl: string;
  daysCount?: number | undefined;
  customAlias?: string | undefined;
  turnstileToken?: string | undefined;
  expirationReminder?: boolean | undefined;
}

export interface AbuseReportRequest {
  shortUrlOrHash: string;
  reason?: string | undefined;
}

export interface AbuseReportResponse {
  reportId: string | null;
  urlHash: string;
}

export const MAX_USER_URLS_PAGE_SIZE = 100;

function normalizeUrlMappingsPage(
  responseData: PaginatedResponse<UrlMapping>
): PaginatedResponse<UrlMapping> {
  return {
    ...responseData,
    content: responseData.content.map((mapping: UrlMapping) => ({
      ...mapping,
      shortUrl: normalizeShortUrl(mapping.shortUrl),
    })),
  };
}

export async function createUrl(data: CreateUrlRequest): Promise<{ shortUrl: string }> {
  const response = await httpClient.post(endpoints.urls.create, data);
  return {
    ...response.data,
    shortUrl: normalizeShortUrl(response.data.shortUrl),
  };
}

export async function getUserUrls(
  page = 0,
  size = 6,
  signal?: AbortSignal
): Promise<PaginatedResponse<UrlMapping>> {
  const response = await httpClient.get(endpoints.urls.list, {
    params: { page, size },
    signal,
  });

  return normalizeUrlMappingsPage(response.data);
}

export async function getUserUrlsUpTo(limit: number, signal?: AbortSignal): Promise<UrlMapping[]> {
  if (limit <= 0) return [];

  // Spring calculates the offset as page * size, including the last page.
  const size = Math.min(limit, MAX_USER_URLS_PAGE_SIZE);
  // Inserts between offset-based pages can repeat the last row of a page.
  // Bound the walk to the initial page count, even if the collection grows.
  const mappings = new Map<string, UrlMapping>();
  let pages = Infinity;
  for (let page = 0; page < pages && mappings.size < limit; page++) {
    signal?.throwIfAborted();
    const { content, totalPages } = await getUserUrls(page, size, signal);
    if (!content.length) break;
    pages = Math.min(pages, totalPages);
    for (const mapping of content) {
      mappings.set(mapping.urlHash, mapping);
      if (mappings.size === limit) break;
    }
  }
  return [...mappings.values()];
}

export async function getUrlDetails(hash: string, signal?: AbortSignal): Promise<UrlMapping> {
  const response = await httpClient.get(endpoints.urls.details(hash), { signal });
  return {
    ...response.data,
    shortUrl: normalizeShortUrl(response.data.shortUrl),
  };
}

export async function deleteUrl(hash: string): Promise<void> {
  await httpClient.delete(endpoints.urls.delete(hash));
}

export async function updateUrl(hash: string, originalUrl: string): Promise<UrlMapping> {
  const response = await httpClient.put(endpoints.urls.details(hash), { originalUrl });
  return { ...response.data, shortUrl: normalizeShortUrl(response.data.shortUrl) };
}

export async function reportAbuse(data: AbuseReportRequest): Promise<AbuseReportResponse> {
  const response = await httpClient.post(endpoints.abuseReports.create, data);
  return response.data;
}
