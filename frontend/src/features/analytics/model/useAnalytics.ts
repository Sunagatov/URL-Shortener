import { useEffect, useState } from 'react';
import { loadAnalytics, type AnalyticsReport } from '@/features/analytics/api/analyticsApi';
import type { EventType } from '@/features/analytics/types/analytics';

export function lastDays(days: number) {
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}

export function useAnalytics(urlHash?: string) {
  const [dateRange, setDateRange] = useState(() => lastDays(7));
  const [eventType, setEventType] = useState<EventType>();
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      setError(null);
      setReport(null);
      try {
        const result = await loadAnalytics({ ...dateRange, eventType }, signal, urlHash);
        if (!signal.aborted) setReport(result);
      } catch {
        if (signal.aborted) return;
        // The panels form one report. Stop the remaining requests if a panel fails.
        controller.abort();
        setError('Failed to load analytics');
      }
    }

    void load();
    return () => controller.abort();
  }, [dateRange, eventType, urlHash]);

  return {
    report,
    error,
    dateRange,
    setDateRange,
    eventType,
    setEventType,
    refresh: () => setDateRange(current => ({ ...current })),
  };
}
