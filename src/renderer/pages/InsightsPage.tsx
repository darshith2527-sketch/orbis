import { BarChart3 } from 'lucide-react';
import { useMemo } from 'react';
import type { BrowserState } from '../../shared/types';
import { buildInsights } from '../lib/derive';
import { useVisits } from '../lib/useVisits';
import { EmptyState, Meter, Panel, Stat } from '../components/ui';
import { PageShell } from '../components/PageShell';

/**
 * Browsing Insights.
 *
 * Every figure here is counted from recorded data. The one metric people expect
 * and will not find is time-on-site: the engine records when a page was visited
 * but not when it was left, so any duration would be a guess presented as a
 * measurement. It is omitted and the omission is stated, rather than filled in.
 */
export function InsightsPage({ state }: { state: BrowserState }) {
  const visits = useVisits(state);
  const i = useMemo(() => buildInsights(state, visits), [state, visits]);

  if (i.totalPages === 0) {
    return (
      <PageShell title="Browsing Insights" subtitle="Counted from your recorded activity.">
        <EmptyState
          icon={<BarChart3 size={22} />}
          title="Nothing to measure yet"
          body="Visit some pages and ORBIS will summarise where you have been."
        />
      </PageShell>
    );
  }

  const maxDomain = i.topDomains[0]?.count ?? 1;
  const totalNav = i.navigationTypes.reduce((n, t) => n + t.count, 0);

  return (
    <PageShell
      title="Browsing Insights"
      subtitle="Counted from your recorded activity in this session."
    >
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Pages visited" value={i.totalPages} />
        <Stat label="Unique sites" value={i.uniqueDomains} />
        <Stat label="Open tabs" value={i.openTabs} />
        <Stat
          label="Actions recorded"
          value={i.actionsRecorded}
          sub={i.refusedActions > 0 ? `${i.refusedActions} refused` : 'none refused'}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Panel title="Most visited" hint={`${i.topDomains.length} sites`}>
          <ul className="space-y-3 px-4 py-3.5">
            {i.topDomains.map((d) => (
              <li key={d.domain}>
                <div className="mb-1 flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate text-tiny text-text">{d.domain}</span>
                  <span className="shrink-0 text-micro tabular-nums text-text-faint">
                    {d.count}
                  </span>
                </div>
                <Meter value={d.count} total={maxDomain} />
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="How you navigated" hint={`${totalNav} navigations`}>
          <ul className="space-y-3 px-4 py-3.5">
            {i.navigationTypes.map((t) => (
              <li key={t.type}>
                <div className="mb-1 flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate text-tiny text-text">{t.type}</span>
                  <span className="shrink-0 text-micro tabular-nums text-text-faint">
                    {t.count}
                  </span>
                </div>
                <Meter value={t.count} total={totalNav} tone="dim" />
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {i.busiestTab && (
        <p className="mt-4 text-tiny text-text-faint">
          Busiest tab: <span className="text-text">{i.busiestTab.title}</span> with{' '}
          {i.busiestTab.count} {i.busiestTab.count === 1 ? 'page' : 'pages'} in its history.
        </p>
      )}

      <p className="mt-4 text-tiny leading-relaxed text-text-faint">
        No time-on-site figure appears here. ORBIS records when a page was visited but not when it
        was left, so any duration would be an estimate presented as a measurement.
      </p>
    </PageShell>
  );
}
