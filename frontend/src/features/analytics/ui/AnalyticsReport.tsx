import type { useAnalytics } from '@/features/analytics/model/useAnalytics';
import { DateRangeSelector } from './DateRangeSelector';
import { EventTypeFilter } from './EventTypeFilter';
import { SummaryCards } from './SummaryCards';
import { TimeseriesChart } from './TimeseriesChart';
import { BreakdownGrid } from './BreakdownPanel';
import { TopLinksTable } from './TopLinksTable';
import { AnalyticsLoadingSkeleton } from './AnalyticsLoadingSkeleton';

type Analytics = ReturnType<typeof useAnalytics>;

export function AnalyticsControls({ analytics }: { analytics: Analytics }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <EventTypeFilter value={analytics.eventType} onChange={analytics.setEventType} />
      <DateRangeSelector
        dateRange={analytics.dateRange}
        onDateRangeChange={analytics.setDateRange}
      />
    </div>
  );
}

export function AnalyticsResults({ analytics }: { analytics: Analytics }) {
  const { report, error, refresh } = analytics;
  if (error) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-[color:var(--danger)] bg-[var(--danger-bg)] p-6 text-center"
      >
        <p className="text-sm text-[color:var(--danger-text)]">{error}</p>
        <button type="button" className="mt-2 text-sm underline" onClick={refresh}>
          Try again
        </button>
      </div>
    );
  }
  if (!report) return <AnalyticsLoadingSkeleton />;

  const { summary, timeseries, topLinks, breakdowns } = report;
  const eventType = summary.filters.eventType;
  const metric =
    eventType === 'QR_SCAN' ? 'QR Scans' : eventType === 'LINK_CLICK' ? 'Link Clicks' : 'Visits';

  return (
    <div className="space-y-5">
      <SummaryCards summary={summary} metric={metric} />
      <TimeseriesChart timeseries={timeseries} metric={metric} />
      {topLinks && <TopLinksTable topLinks={topLinks} />}
      <BreakdownGrid breakdowns={breakdowns} />
    </div>
  );
}
