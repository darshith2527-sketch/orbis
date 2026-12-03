import { useCallback, useEffect, useState } from 'react';
import type { Bookmark, BrowserState } from '../../shared/types';
import type { BookmarksPayload } from '../../shared/ipc';

/**
 * The saved bookmarks, newest first. They live in the main process; every
 * change there is broadcast as a state change, so refetching on `state` keeps
 * every view in step. `apply` takes a reply from a change made here, so the
 * view updates without waiting for that broadcast.
 */
export function useBookmarks(state: BrowserState | null): {
  bookmarks: Bookmark[];
  apply: (p: BookmarksPayload) => void;
} {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  useEffect(() => {
    let current = true;
    void window.orbis.getBookmarks().then((p) => {
      if (current) setBookmarks(p.bookmarks);
    });
    return () => {
      current = false;
    };
  }, [state]);
  const apply = useCallback((p: BookmarksPayload) => setBookmarks(p.bookmarks), []);
  return { bookmarks, apply };
}
