import {
  AppWindow,
  ArrowRight,
  Bookmark,
  Command as CommandIcon,
  Globe,
  History,
  LayoutGrid,
  Search,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Bookmark as BookmarkT, BrowserState } from '../../shared/types';
import {
  searchCommands,
  type Command,
  type CommandContext,
  type CommandKind,
} from '../lib/commands';
import { useVisits } from '../lib/useVisits';

/**
 * The Command Center (Cmd/Ctrl+K): one box that finds open tabs, bookmarks,
 * history, ORBIS pages and actions, or opens what was typed as an address or a
 * web search. Mounted only while open, so its history read happens on demand.
 */

const KIND_LABEL: Record<CommandKind, string> = {
  go: '',
  tab: 'Open tab',
  bookmark: 'Bookmark',
  history: 'History',
  page: 'ORBIS',
  action: 'Action',
};

const KIND_ICON: Record<CommandKind, ReactNode> = {
  go: <Globe size={15} />,
  tab: <AppWindow size={15} />,
  bookmark: <Bookmark size={15} />,
  history: <History size={15} />,
  page: <LayoutGrid size={15} />,
  action: <Zap size={15} />,
};

export function CommandCenter({
  state,
  bookmarks,
  context,
  onRun,
  onClose,
}: {
  state: BrowserState;
  bookmarks: BookmarkT[];
  context: CommandContext;
  onRun: (c: Command) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const visits = useVisits(state);
  const listRef = useRef<HTMLUListElement>(null);

  const results = useMemo(
    () => searchCommands({ state, bookmarks, visits, context }, query),
    [state, bookmarks, visits, context, query],
  );

  // A new query starts at the top; a shrinking list never leaves the
  // selection past its end.
  useEffect(() => setSelected(0), [query]);
  const current = Math.min(selected, Math.max(results.length - 1, 0));

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${current}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const run = (c: Command | undefined) => {
    if (!c) return;
    onClose();
    onRun(c);
  };

  return (
    <div
      className="orbis-fade-in fixed inset-0 z-50 flex items-start justify-center bg-bg/60 px-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command Center"
        className="orbis-pop-in flex max-h-[70vh] w-full max-w-[640px] flex-col overflow-hidden rounded-panel bg-overlay shadow-overlay ring-1 ring-line"
      >
        <div className="flex items-center gap-3 border-b border-line-soft px-4">
          <Search size={17} className="shrink-0 text-text-faint" aria-hidden />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelected((i) => Math.min(i + 1, results.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelected((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                run(results[current]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Search tabs, bookmarks, history, or type an address"
            aria-label="Command Center search"
            aria-controls="command-results"
            aria-activedescendant={results[current] ? `command-${current}` : undefined}
            spellCheck={false}
            autoComplete="off"
            className="h-14 min-w-0 flex-1 bg-transparent text-lg text-text outline-none placeholder:text-text-faint"
          />
          <kbd className="shrink-0 rounded-md bg-fill-strong px-1.5 py-0.5 text-micro text-text-faint">
            esc
          </kbd>
        </div>

        {results.length === 0 ? (
          <p className="px-4 py-10 text-center text-small text-text-faint">
            Nothing matches “{query.trim()}”.
          </p>
        ) : (
          <ul
            ref={listRef}
            id="command-results"
            role="listbox"
            aria-label="Results"
            className="min-h-0 overflow-y-auto p-2"
          >
            {results.map((c, i) => {
              const active = i === current;
              return (
                <li
                  key={c.id}
                  id={`command-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={active}
                  onMouseMove={() => setSelected(i)}
                  onClick={() => run(c)}
                  className={[
                    'flex cursor-pointer items-center gap-3 rounded-row px-3 py-2',
                    active ? 'bg-accent/20 ring-1 ring-accent/30' : '',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'grid h-8 w-8 shrink-0 place-items-center rounded-control',
                      active ? 'bg-accent/30 text-text' : 'bg-fill text-text-dim',
                    ].join(' ')}
                  >
                    {KIND_ICON[c.kind]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-md text-text">{c.title}</span>
                    <span className="block truncate text-tiny text-text-faint">{c.subtitle}</span>
                  </span>
                  {c.shortcut && (
                    <kbd className="shrink-0 rounded-md bg-fill-strong px-1.5 py-0.5 text-micro text-text-dim">
                      {c.shortcut}
                    </kbd>
                  )}
                  {KIND_LABEL[c.kind] && (
                    <span className="w-16 shrink-0 text-right text-micro text-text-faint">
                      {KIND_LABEL[c.kind]}
                    </span>
                  )}
                  {active && <ArrowRight size={14} className="shrink-0 text-text-dim" />}
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex items-center gap-4 border-t border-line-soft px-4 py-2 text-micro text-text-faint">
          <span className="flex items-center gap-1.5">
            <CommandIcon size={11} /> K to open
          </span>
          <span>↑ ↓ to choose</span>
          <span>↵ to open</span>
        </div>
      </div>
    </div>
  );
}
