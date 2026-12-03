import { ArrowUpRight, Compass, History, Share2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { BrowserState } from '../../shared/types';
import { domainCounts, formatTime } from '../lib/derive';
import { useVisits } from '../lib/useVisits';
import type { Destination } from '../lib/destinations';

/**
 * The start page.
 *
 * A clean entry point rather than a dashboard: identity, one prominent input,
 * and the user's own recent and frequent pages — all real, all from recorded
 * history. When there is no history, it says so instead of showing placeholder
 * tiles.
 */
export function StartPage({
  state,
  onNavigate,
  onGo,
}: {
  state: BrowserState;
  onNavigate: (url: string) => void;
  onGo: (d: Destination) => void;
}) {
  const [value, setValue] = useState('');
  const entries = useVisits(state);
  const recent = entries.slice(0, 6);
  const frequent = useMemo(() => domainCounts(entries).slice(0, 6), [entries]);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center px-8 py-12">
        <div className="mb-8 text-center">
          <h1 className="text-display font-semibold tracking-[0.1em] text-text">ORBIS</h1>
          <p className="mt-1 text-small text-text-faint">The web, connected.</p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const v = value.trim();
            if (v) {
              onNavigate(v);
              setValue('');
            }
          }}
          className="mb-10"
        >
          <div className="flex h-11 items-center gap-2.5 rounded-[var(--radius-panel)] bg-raised px-4 ring-1 ring-line focus-within:ring-accent/60">
            <Compass size={16} className="shrink-0 text-text-faint" aria-hidden />
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Search Google or enter a web address"
              aria-label="Search or enter a web address"
              spellCheck={false}
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-text-faint/80"
            />
          </div>
        </form>

        <div className="grid gap-6 sm:grid-cols-2">
          <section>
            <h2 className="mb-2.5 text-micro font-semibold uppercase tracking-[0.1em] text-text-faint">
              Recent
            </h2>
            {recent.length === 0 ? (
              <p className="text-tiny text-text-faint/80">
                Pages you visit will appear here.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {recent.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(e.url)}
                      title={e.url}
                      className="flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2 py-1.5 text-left text-tiny text-text-dim hover:bg-raised hover:text-text"
                    >
                      <span className="min-w-0 flex-1 truncate">{e.title}</span>
                      <span className="shrink-0 text-micro tabular-nums text-text-faint">
                        {formatTime(e.visitedAt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className="mb-2.5 text-micro font-semibold uppercase tracking-[0.1em] text-text-faint">
              Most visited
            </h2>
            {frequent.length === 0 ? (
              <p className="text-tiny text-text-faint/80">
                Sites you return to will be listed here.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {frequent.map((d) => (
                  <li key={d.domain}>
                    <button
                      type="button"
                      onClick={() => onNavigate(d.domain)}
                      className="flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2 py-1.5 text-left text-tiny text-text-dim hover:bg-raised hover:text-text"
                    >
                      <span className="min-w-0 flex-1 truncate">{d.domain}</span>
                      <span className="shrink-0 text-micro tabular-nums text-text-faint">
                        {d.count}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="mt-10 flex flex-wrap justify-center gap-2">
          <Shortcut icon={<History size={13} />} label="History" onClick={() => onGo('history')} />
          <Shortcut
            icon={<Share2 size={13} />}
            label="Visual History"
            onClick={() => onGo('visual-history')}
          />
        </div>
      </div>
    </div>
  );
}

function Shortcut({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-tiny text-text-dim ring-1 ring-line-soft hover:text-text hover:ring-line-strong"
    >
      {icon}
      {label}
      <ArrowUpRight size={11} className="text-text-faint" />
    </button>
  );
}
