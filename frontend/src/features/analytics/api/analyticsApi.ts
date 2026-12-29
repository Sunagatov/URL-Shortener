import httpClient from '@/shared/api/httpClient';
import { endpoints } from '@/shared/api/endpoints';
import type {
  AnalyticsSummary,
  AnalyticsTimeseries,
  AnalyticsBreakdown,
  AnalyticsTopLinks,
  AnalyticsParams,
} from '@/features/analytics/types/analytics';

const dimensions = ['referrers', 'locations', 'devices', 'browsers', 'operating-systems'];

export async function loadAnalytics(
  filters: AnalyticsParams,
  signal: AbortSignal,
  urlHash?: string
) {
  const params = {
    ...filters,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    includeBots: false,
  };
  const get = async <T>(url: string) => (await httpClient.get<T>(url, { params, signal })).data;
  const account = endpoints.analytics;
  const link = endpoints.urls.analytics;

  const [summary, timeseries, topLinks, ...breakdowns] = await Promise.all([
    get<AnalyticsSummary>(urlHash ? link.summary(urlHash) : account.summary),
    get<AnalyticsTimeseries>(urlHash ? link.timeseries(urlHash) : account.timeseries),
    urlHash ? null : get<AnalyticsTopLinks>(account.topLinks),
    ...dimensions.map(dimension =>
      get<AnalyticsBreakdown>(
        urlHash ? link.breakdown(urlHash, dimension) : account.breakdown(dimension)
      )
    ),
  ]);

  return {
    summary,
    timeseries,
    topLinks,
    breakdowns: Object.fromEntries(dimensions.map((key, i) => [key, breakdowns[i]])),
  };
}

export type AnalyticsReport = Awaited<ReturnType<typeof loadAnalytics>>;
