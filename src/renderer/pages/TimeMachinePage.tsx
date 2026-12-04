import { ChevronRight, History, Save } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SnapshotKind, SnapshotSummary } from '../../shared/ipc';
import { Badge, Button, Confirm, EmptyState, Panel } from '../components/ui';
import { PageShell } from '../components/PageShell';
import { WS_DOT } from '../components/WorkspaceSwitcher';

/**
 * Session Time Machine.
 *
 * Every saved moment of the session, newest first, grouped by day. ORBIS saves
 * one every ten minutes when something open has changed, one when it closes,
 * and one whenever you ask. Each can be looked into before anything happens.
 *
 * Restoring never loses what is open. "Restore beside" adds the snapshot's
 * workspaces next to the current ones. "Replace" closes what is open, but only
 * after saving it as a snapshot of its own, so a replace can be undone from
 * this same list.
 */

const KIND_LABEL: Record<SnapshotKind, string> = {
  auto: 'Automatic',
  manual: 'Saved',
  'on-quit': 'On close',
  'before-restore': 'Before restore',
  'before-update': 'Before update',
};

export function TimeMachinePage({ onRestored }: { onRestored: () => void }) {
  const [items, setItems] = useState<SnapshotSummary[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; what: 'replace' | 'delete' } | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'danger'; text: string } | null>(null);

  const refresh = useCallback(() => {
    void window.orbis.listSnapshots().then(setItems);
  }, []);
  useEffect(refresh, [refresh]);

  const save = () =>
    void window.orbis.takeSnapshot().then((list) => {
      setItems(list);
      setMessage(
        list.length && list[0].kind === 'manual' && Date.now() - list[0].takenAt < 5000
          ? { tone: 'ok', text: 'Saved what is open now.' }
          : { tone: 'danger', text: 'Nothing to save: no tab has a page open.' },
      );
    });

  const restore = (id: string, mode: 'add' | 'replace') => {
    setConfirm(null);
    void window.orbis.restoreSnapshot(id, mode).then((r) => {
      if (!r.ok) {
        setMessage({
          tone: 'danger',
          text: 'That snapshot could not be read, so nothing changed.',
        });
        return;
      }
      refresh();
      onRestored();
    });
  };

  const remove = (id: string) => {
    setConfirm(null);
    void window.orbis.deleteSnapshot(id).then(setItems);
  };

  const days = useMemo(() => groupByDay(items ?? []), [items]);

  return (
    <PageShell
      title="Session Time Machine"
      subtitle="Go back to how your workspaces and tabs were. Saved on this device only."
      toolbar={
        <Button variant="accent" onClick={save}>
          <Save size={14} aria-hidden />
          Save snapshot now
        </Button>
      }
    >
      {message && (
        <p
          role="status"
          className={`mb-4 text-small ${message.tone === 'ok' ? 'text-ok' : 'text-danger'}`}
        >
          {message.text}
        </p>
      )}

      {items !== null && items.length === 0 && (
        <Panel>
          <EmptyState
            icon={<History size={22} />}
            title="No snapshots yet"
            body="ORBIS saves one every ten minutes while your tabs change, and one when it closes. You can save one now."
          />
        </Panel>
      )}

      <div className="space-y-6">
        {days.map(([day, list]) => (
          <section key={day}>
            <h2 className="mb-2 text-small font-medium text-text-dim">{day}</h2>
            <Panel>
              <ul className="divide-y divide-line-soft">
                {list.map((s) => {
                  const expanded = open === s.id;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setOpen(expanded ? null : s.id)}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-fill-strong/50"
                      >
                        <ChevronRight
                          size={14}
                          aria-hidden
                          className={`shrink-0 text-text-faint transition-transform ${expanded ? 'rotate-90' : ''}`}
                        />
                        <span className="w-16 shrink-0 text-small tabular-nums text-text">
                          {new Date(s.takenAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-small text-text-dim">
                          {s.workspaces.map((w, i) => (
                            <span key={i} className="flex items-center gap-1">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${WS_DOT[w.color]}`}
                                aria-hidden
                              />
                              {w.name}
                            </span>
                          ))}
                        </span>
                        <span className="shrink-0 text-tiny tabular-nums text-text-faint">
                          {s.tabCount} {s.tabCount === 1 ? 'tab' : 'tabs'}
                          {s.groupCount > 0 &&
                            ` · ${s.groupCount} ${s.groupCount === 1 ? 'group' : 'groups'}`}
                        </span>
                        <Badge tone={s.kind === 'manual' ? 'accent' : 'neutral'}>
                          {KIND_LABEL[s.kind]}
                        </Badge>
                      </button>

                      {expanded && (
                        <div className="orbis-fade-in space-y-3 px-4 pb-4 pl-11">
                          {s.workspaces.map((w, i) => (
                            <div key={i}>
                              <p className="mb-1 flex items-center gap-1.5 text-tiny font-medium text-text-dim">
                                <span
                                  className={`h-2 w-2 rounded-full ${WS_DOT[w.color]}`}
                                  aria-hidden
                                />
                                {w.name}
                              </p>
                              <ul className="space-y-0.5">
                                {w.tabs.map((t, j) => (
                                  <li key={j} className="flex gap-2 text-small">
                                    <span className="min-w-0 max-w-[45%] truncate text-text">
                                      {t.title}
                                    </span>
                                    <span className="min-w-0 flex-1 truncate text-text-faint">
                                      {t.url || 'No page'}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {confirm?.id === s.id ? (
                              <Confirm
                                question={
                                  confirm.what === 'replace'
                                    ? 'Close everything open and restore this?'
                                    : 'Delete this snapshot?'
                                }
                                confirmLabel={confirm.what === 'replace' ? 'Replace' : 'Delete'}
                                hint={
                                  confirm.what === 'replace'
                                    ? 'What is open now is saved as a snapshot first.'
                                    : 'Your open tabs and history are not affected.'
                                }
                                onConfirm={() =>
                                  confirm.what === 'replace'
                                    ? restore(s.id, 'replace')
                                    : remove(s.id)
                                }
                                onCancel={() => setConfirm(null)}
                              />
                            ) : (
                              <>
                                <Button
                                  variant="accent"
                                  size="sm"
                                  title="Adds these workspaces beside yours. Nothing open is closed."
                                  onClick={() => restore(s.id, 'add')}
                                >
                                  Restore beside current
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() => setConfirm({ id: s.id, what: 'replace' })}
                                >
                                  Replace current session…
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="ml-auto"
                                  onClick={() => setConfirm({ id: s.id, what: 'delete' })}
                                >
                                  Delete
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Panel>
          </section>
        ))}
      </div>
    </PageShell>
  );
}

function groupByDay(items: SnapshotSummary[]): [string, SnapshotSummary[]][] {
  const out = new Map<string, SnapshotSummary[]>();
  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86_400_000).toDateString();
  for (const s of items) {
    const d = new Date(s.takenAt);
    const key =
      d.toDateString() === today
        ? 'Today'
        : d.toDateString() === yesterday
          ? 'Yesterday'
          : d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    if (!out.has(key)) out.set(key, []);
    out.get(key)!.push(s);
  }
  return [...out];
}
