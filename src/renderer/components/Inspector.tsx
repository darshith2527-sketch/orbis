import { ShieldAlert, ShieldCheck, X } from 'lucide-react';
import type { BrowserState, LogRecord, Tab } from '../../shared/types';
import { EmptyState, IconButton } from './ui';

/**
 * The engine inspector.
 *
 * This panel is the reason ORBIS reads as engineering rather than a styled
 * form: the navigation engine's own state sits beside the browser, so the
 * forward-history rule can be watched happening rather than taken on trust.
 * Three stacked sections — this tab's path, the action log, the invariant
 * verdict — each driven by real engine state.
 */
export function Inspector({
  state,
  activeTab,
  lastRecord,
  onClose,
}: {
  state: BrowserState;
  activeTab: Tab | null;
  lastRecord: LogRecord | null;
  onClose: () => void;
}) {
  const log = [...state.log].reverse().slice(0, 50);
  const v = lastRecord?.validation;
  const ok = v?.ok ?? true;

  return (
    <aside
      aria-label="Engine inspector"
      className="flex w-[320px] shrink-0 flex-col border-l border-line-soft bg-surface"
    >
      <header className="flex h-9 shrink-0 items-center gap-2 border-b border-line-soft px-3">
        <h2 className="text-micro font-semibold uppercase tracking-[0.1em] text-text-dim">
          Engine
        </h2>
        <span
          className={[
            'ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-micro font-medium ring-1',
            ok ? 'text-ok ring-ok/30' : 'text-danger ring-danger/40',
          ].join(' ')}
          title={
            ok
              ? 'All invariants held after the last action'
              : 'An invariant failed; the action was rolled back'
          }
        >
          {ok ? <ShieldCheck size={10} /> : <ShieldAlert size={10} />}
          {ok ? `${v?.checked ?? 10}/${v?.checked ?? 10}` : 'FAIL'}
        </span>
        <IconButton label="Hide inspector" size="sm" onClick={onClose}>
          <X size={12} />
        </IconButton>
      </header>

      {!ok && v && (
        <div className="border-b border-line-soft bg-danger/5 px-3 py-2">
          <p className="text-micro text-danger">
            {v.failures.length} invariant{v.failures.length === 1 ? '' : 's'} failed after{' '}
            {lastRecord?.action}. Rolled back.
          </p>
          <ul className="mt-1 space-y-0.5">
            {v.failures.map((f) => (
              <li key={`${f.id}-${f.message}`} className="text-micro text-text-dim">
                <span className="font-medium text-text">{f.id}</span> — {f.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <section className="flex min-h-0 flex-1 flex-col border-b border-line-soft">
        <Head title="This tab's path" hint={activeTab ? `${activeTab.entries.length}` : ''} />
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {!activeTab || activeTab.entries.length === 0 ? (
            <EmptyState title="No pages yet" body="This tab's history will appear here." />
          ) : (
            <ol className="space-y-0.5">
              {activeTab.entries.map((entry, i) => {
                const isCurrent = i === activeTab.currentIndex;
                const isAhead = i > activeTab.currentIndex;
                return (
                  <li
                    key={entry.id}
                    className={[
                      'flex items-center gap-2 rounded-control px-2 py-1.5 text-micro',
                      isCurrent ? 'bg-accent/12 text-text ring-1 ring-accent/30' : '',
                      // Dimmed, not hidden: the forward branch has to be visible
                      // for its disappearance on the next visit to be legible.
                      isAhead ? 'text-text-faint/50' : 'text-text-dim',
                    ].join(' ')}
                    title={entry.url}
                  >
                    <span className="w-3 shrink-0 text-right tabular-nums opacity-60">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                    {isCurrent && <span className="shrink-0 text-accent-soft">current</span>}
                    {isAhead && <span className="shrink-0">ahead</span>}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>

      <section className="flex min-h-0 flex-[1.2] flex-col">
        <Head title="Action log" hint={`${state.log.length}`} />
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {log.length === 0 ? (
            <EmptyState title="No actions yet" />
          ) : (
            <ul className="space-y-0.5">
              {log.map((r) => (
                <li key={r.seq} className="rounded-control px-2 py-1.5">
                  <div className="flex items-baseline gap-2 text-micro">
                    <span className="w-5 shrink-0 text-right tabular-nums text-text-faint/60">
                      {r.seq}
                    </span>
                    <span className="font-medium text-text">{r.action}</span>
                    {r.outcome === 'REFUSED' && (
                      <span className="text-danger">refused · {r.reason}</span>
                    )}
                    {r.outcome === 'ROLLED_BACK' && (
                      <span className="text-danger">rolled back</span>
                    )}
                    <span
                      className={[
                        'ml-auto shrink-0',
                        r.validation.ok ? 'text-ok/70' : 'text-danger',
                      ].join(' ')}
                    >
                      {r.validation.ok ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                  <p className="pl-7 text-micro text-text-faint">{detailLine(r)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </aside>
  );
}

function detailLine(r: LogRecord): string {
  const parts: string[] = [];
  if (typeof r.detail?.discardedCount === 'number') {
    const n = r.detail.discardedCount as number;
    // The forward-truncation requirement, reported as a number on every visit.
    parts.push(n > 0 ? `discarded ${n} ahead` : 'discarded 0');
  }
  if (typeof r.detail?.from === 'number' && typeof r.detail?.to === 'number') {
    parts.push(`index ${r.detail.from} → ${r.detail.to}`);
  }
  if (r.detail?.replaced) parts.push('replaced current entry');
  if (r.detail?.tabId) parts.push(String(r.detail.tabId));
  if (parts.length === 0)
    parts.push(`${r.before.historyLength} → ${r.after.historyLength} entries`);
  return parts.join(' · ');
}

function Head({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex shrink-0 items-baseline gap-2 px-3 py-2">
      <h3 className="text-micro font-semibold uppercase tracking-[0.1em] text-text-faint">
        {title}
      </h3>
      {hint && <span className="ml-auto text-micro tabular-nums text-text-faint/60">{hint}</span>}
    </div>
  );
}
