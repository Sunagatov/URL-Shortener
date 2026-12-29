import { useCallback, useEffect, useRef, useState } from 'react';
import { getUserUrlsUpTo, type UrlMapping } from './urlMappingsApi';
import { getApiErrorMessage } from '@/shared/lib/apiErrors';
import { useToast } from '@/shared/ui';

export function useUserUrls(limit: number) {
  const toast = useToast();
  const pending = useRef<AbortController | null>(null);
  const [mappings, setMappings] = useState<UrlMapping[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setIsLoading(true);
    try {
      const result = await getUserUrlsUpTo(limit, signal);
      if (signal.aborted) return;
      setMappings(result);
      setError(null);
    } catch (requestError) {
      if (signal.aborted) return;
      const message = getApiErrorMessage(requestError, 'Failed to fetch URL mappings.');
      setError(message);
      toast.error(message);
    } finally {
      if (!signal.aborted) setIsLoading(false);
    }
  }, [limit, toast]);

  useEffect(() => {
    void refetch();
    return () => pending.current?.abort();
  }, [refetch]);

  return { mappings, setMappings, isLoading, error, setError, refetch };
}
