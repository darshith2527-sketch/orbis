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
import { searchCommands, type Command, type CommandContext, type CommandKind } from '../lib/commands';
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
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command Center"
        className="flex max-h-[70vh] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl bg-[#15131f] shadow-[0_24px_80px_-12px] shadow-black/80 ring-1 ring-white/[0.09]"
      >
        <div className="flex items-center gap-3 border-b border-white/[0.07] px-4">
          <Search size={17} className="shrink-0 text-white/45" aria-hidden />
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
            className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-white outline-none placeholder:text-white/35"
          />
          <kbd className="shrink-0 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-micro text-white/45">
            esc
          </kbd>
        </div>

        {results.length === 0 ? (
          <p className="px-4 py-10 text-center text-small text-white/45">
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
                    'flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2',
                    active ? 'bg-accent/20 ring-1 ring-accent/30' : '',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'grid h-8 w-8 shrink-0 place-items-center rounded-lg',
                      active ? 'bg-accent/30 text-white' : 'bg-white/[0.05] text-white/60',
                    ].join(' ')}
                  >
                    {KIND_ICON[c.kind]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] text-white">{c.title}</span>
                    <span className="block truncate text-tiny text-white/45">{c.subtitle}</span>
                  </span>
                  {c.shortcut && (
                    <kbd className="shrink-0 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-micro text-white/50">
                      {c.shortcut}
                    </kbd>
                  )}
                  {KIND_LABEL[c.kind] && (
                    <span className="w-16 shrink-0 text-right text-micro text-white/35">
                      {KIND_LABEL[c.kind]}
                    </span>
                  )}
                  {active && <ArrowRight size={14} className="shrink-0 text-white/60" />}
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex items-center gap-4 border-t border-white/[0.07] px-4 py-2 text-micro text-white/40">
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
