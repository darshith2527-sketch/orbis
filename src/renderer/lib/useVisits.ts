import { useEffect, useMemo, useState } from 'react';
import type { BrowserState } from '../../shared/types';
import type { HistoryPayload } from '../../shared/ipc';
import { mergeVisits, type EntryWithTab } from './derive';

/**
 * Every recorded visit — open tabs, closed tabs and past sessions — newest
 * first. The archive lives in the main process and is fetched again whenever
 * engine state changes, which is rare while an internal page is showing.
 */
export function useVisits(state: BrowserState): EntryWithTab[] {
  // Null until the archive arrives. Nothing is shown meanwhile: showing the
  // live tabs alone could briefly list pages the user has cleared.
  const [archived, setArchived] = useState<HistoryPayload | null>(null);
  useEffect(() => {
    let current = true;
    void window.orbis.getHistory().then((v) => {
      if (current) setArchived(v);
    });
    return () => {
      current = false;
    };
  }, [state]);
  return useMemo(
    () => (archived ? mergeVisits(archived.visits, state, archived.clearedBefore) : []),
    [archived, state],
  );
}
