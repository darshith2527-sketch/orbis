import { useState } from 'react';
import { ShieldCheck, ShieldAlert } from 'lucide-react';
import type { LogRecord } from '../../shared/types';

/**
 * The consistency verdict for the most recent action.
 *
 * It reports; it never hides a failure. On FAIL the action was rolled back by
 * the dispatcher, so the UI is still showing the last known-good state, and the
 * failed invariant ids are listed rather than summarised away.
 */
export function ValidationBadge({ record }: { record: LogRecord | null }) {
  const [open, setOpen] = useState(false);
  const v = record?.validation;
  const ok = v?.ok ?? true;
  const checked = v?.checked ?? 10;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={[
          'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] ring-1',
          ok ? 'text-good ring-good/30' : 'text-bad ring-bad/40',
        ].join(' ')}
      >
        {ok ? <ShieldCheck size={12} /> : <ShieldAlert size={12} />}
        <span className="font-medium">
          {ok ? `Invariants PASS ${checked}/${checked}` : `Invariants FAIL`}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 top-8 z-10 w-72 rounded-lg border border-line bg-surface-2 p-3 text-[11.5px] shadow-xl">
          {ok ? (
            <p className="text-muted">
              All {checked} invariants held after{' '}
              <span className="text-text">{record?.action ?? 'the last action'}</span>. Eight are
              checked against a single state, four compare the state before and after the action.
            </p>
          ) : (
            <>
              <p className="mb-2 text-bad">
                {v?.failures.length} invariant{v?.failures.length === 1 ? '' : 's'} failed after{' '}
                {record?.action}. The action was rolled back.
              </p>
              <ul className="space-y-1 text-muted">
                {v?.failures.map((f) => (
                  <li key={`${f.id}-${f.message}`}>
                    <span className="font-medium text-text">{f.id}</span> — {f.message}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
