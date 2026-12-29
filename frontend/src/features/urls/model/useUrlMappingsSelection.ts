import { useCallback, useEffect, useMemo, useState } from 'react';
import type { UrlMapping } from '@/features/urls/types/url';

export type SelectionSet = Set<string>;

export function useUrlMappingsSelection(displayMappings: UrlMapping[]) {
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selection, setSelectedHashes] = useState<SelectionSet>(new Set());
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const selectableHashes = useMemo(
    () =>
      new Set(displayMappings.filter(mapping => !mapping.disabled).map(mapping => mapping.urlHash)),
    [displayMappings]
  );

  // Never offer to retry a deletion for an item no longer on this page.
  const selectedHashes = useMemo(
    () => new Set([...selection].filter(hash => selectableHashes.has(hash))),
    [selection, selectableHashes]
  );
  useEffect(() => {
    if (selection.size !== selectedHashes.size) setSelectedHashes(selectedHashes);
  }, [selection, selectedHashes]);

  const toggleSelectMode = useCallback(() => {
    setIsSelectMode(current => !current);
    setSelectedHashes(new Set());
  }, []);

  const toggleSelect = useCallback(
    (hash: string) => {
      if (!selectableHashes.has(hash)) return;
      setSelectedHashes(current => {
        const next = new Set(current);

        if (next.has(hash)) {
          next.delete(hash);
        } else {
          next.add(hash);
        }

        return next;
      });
    },
    [selectableHashes]
  );

  const canSelect = selectableHashes.size > 0;
  const isAllSelected = canSelect && [...selectableHashes].every(hash => selectedHashes.has(hash));

  const toggleSelectAll = useCallback(() => {
    setSelectedHashes(isAllSelected ? new Set() : new Set(selectableHashes));
  }, [selectableHashes, isAllSelected]);

  return {
    clearSelection: () => {
      setSelectedHashes(new Set());
      setIsSelectMode(false);
    },
    canSelect,
    isAllSelected,
    isBulkDeleting,
    isSelectMode,
    selectedHashes,
    setIsBulkDeleting,
    toggleSelect,
    toggleSelectAll,
    toggleSelectMode,
  };
}
