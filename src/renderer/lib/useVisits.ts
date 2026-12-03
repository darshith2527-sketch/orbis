import { useEffect, useMemo, useState } from 'react';
import type { BrowserState, HistoryEntry } from '../../shared/types';
import { mergeVisits, type EntryWithTab } from './derive';

/**
 * Every recorded visit — open tabs, closed tabs and past sessions — newest
 * first. The archive lives in the main process and is fetched again whenever
 * engine state changes, which is rare while an internal page is showing.
 * Until the first fetch returns, the live tabs alone are shown.
 */
export function useVisits(state: BrowserState): EntryWithTab[] {
  const [archived, setArchived] = useState<HistoryEntry[]>([]);
  useEffect(() => {
    let current = true;
    void window.orbis.getHistory().then((v) => {
      if (current) setArchived(v);
    });
    return () => {
      current = false;
    };
  }, [state]);
  return useMemo(() => mergeVisits(archived, state), [archived, state]);
}
