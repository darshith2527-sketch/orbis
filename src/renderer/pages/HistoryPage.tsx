import { History as HistoryIcon, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { BrowserState } from '../../shared/types';
import { allEntries, domainOf, formatTime, groupByDay } from '../lib/derive';
import { EmptyState } from '../components/ui';
import { PageShell } from '../components/PageShell';

/**
 * History across every tab, grouped by day.
 *
 * Shows what the engine recorded and nothing else. Note that this is not the
 * same as a tab's own path: a tab's forward branch discarded by a later visit
 * is gone from the engine entirely, so it cannot appear here either.
 */
export function HistoryPage({
  state,
  onOpen,
}: {
  state: BrowserState;
  onOpen: (url: string) => void;
}) {
  const [query, setQuery] = useState('');
  const entries = useMemo(() => allEntries(state), [state]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) => e.title.toLowerCase().includes(q) || e.url.toLowerCase().includes(q),
    );
  }, [entries, query]);

  const groups = useMemo(() => groupByDay(filtered), [filtered]);

  return (
    <PageShell
      title="History"
      subtitle={`${entries.length} ${entries.length === 1 ? 'page' : 'pages'} across ${state.tabOrder.length} ${state.tabOrder.length === 1 ? 'tab' : 'tabs'}`}
      toolbar={
        <div className="flex h-8 w-64 items-center gap-2 rounded-[var(--radius-control)] bg-raised px-2.5 ring-1 ring-line focus-within:ring-accent/60">
          <Search size={13} className="shrink-0 text-text-faint" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search history"
            aria-label="Search history"
            className="min-w-0 flex-1 bg-transparent text-tiny text-text outline-none placeholder:text-text-faint/80"
          />
        </div>
      }
    >
      {entries.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon size={22} />}
          title="No history yet"
          body="Pages you visit are recorded here, grouped by day, across every tab."
        />
      ) : filtered.length === 0 ? (
        <EmptyState title="No matches" body={`Nothing in history matches “${query}”.`} />
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.key}>
              <h3 className="mb-2 text-micro font-semibold uppercase tracking-[0.1em] text-text-faint">
                {group.label}
              </h3>
              <ul className="overflow-hidden rounded-[var(--radius-panel)] bg-surface ring-1 ring-line-soft">
                {group.entries.map((e, i) => (
                  <li key={e.id} className={i > 0 ? 'border-t border-line-soft' : ''}>
                    <button
                      type="button"
                      onClick={() => onOpen(e.url)}
                      title={`Open ${e.url}`}
                      className="flex w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-raised"
                    >
                      <span className="w-12 shrink-0 text-micro tabular-nums text-text-faint">
                        {formatTime(e.visitedAt)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-tiny text-text">{e.title}</span>
                      <span className="hidden w-40 shrink-0 truncate text-micro text-text-faint sm:block">
                        {domainOf(e.url)}
                      </span>
                      <span className="w-20 shrink-0 truncate text-micro text-text-faint/70">
                        {e.navigationType}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </PageShell>
  );
}
