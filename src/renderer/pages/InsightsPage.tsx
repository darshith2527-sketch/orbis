import { BarChart3, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { BrowserState } from '../../shared/types';
import {
  INSIGHT_RANGES,
  buildInsights,
  dailyVisits,
  filterVisits,
  hourlyVisits,
  navigationLabel,
  rangeDays,
  sittings,
  type InsightRange,
} from '../lib/derive';
import { useVisits } from '../lib/useVisits';
import { EmptyState, IconButton, Meter, Panel, Stat } from '../components/ui';
import { PageShell } from '../components/PageShell';

/**
 * Browsing Insights.
 *
 * Every figure here is counted from recorded visits, for the range and site
 * chosen at the top. Nothing leaves this device and nothing is estimated. The
 * one figure people expect and will not find is time-on-site: ORBIS records
 * when a page was visited but not when it was left, so any duration would be a
 * guess presented as a measurement. "Sittings" say when you were browsing —
 * runs of visits with no gap over half an hour — not how long you read.
 */
export function InsightsPage({ state }: { state: BrowserState }) {
  const visits = useVisits(state);
  const [range, setRange] = useState<InsightRange>('7d');
  const [site, setSite] = useState<string | null>(null);

  const inRange = useMemo(() => filterVisits(visits, range, null), [visits, range]);
  const shown = useMemo(() => filterVisits(inRange, 'all', site), [inRange, site]);
  const i = useMemo(() => buildInsights(state, shown), [state, shown]);
  const sites = useMemo(() => buildInsights(state, inRange).topDomains, [state, inRange]);
  const hours = useMemo(() => hourlyVisits(shown), [shown]);
  const days = useMemo(() => dailyVisits(shown, rangeDays(range, visits)), [shown, range, visits]);
  const runs = useMemo(() => sittings(shown), [shown]);

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="radiogroup"
        aria-label="Date range"
        className="flex rounded-control bg-fill p-0.5 ring-1 ring-line-soft"
      >
        {INSIGHT_RANGES.map((r) => (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={range === r.id}
            onClick={() => setRange(r.id)}
            className={[
              'h-7 rounded-[6px] px-2.5 text-small',
              range === r.id
                ? 'bg-fill-strong text-text ring-1 ring-line'
                : 'text-text-dim hover:text-text',
            ].join(' ')}
          >
            {r.label}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-1">
        <span className="sr-only">Site</span>
        <select
          value={site ?? ''}
          onChange={(e) => setSite(e.target.value || null)}
          className="h-8 max-w-[180px] rounded-control bg-fill px-2 text-small text-text ring-1 ring-line-soft"
        >
          <option value="">All sites</option>
          {site && !sites.some((s) => s.domain === site) && <option value={site}>{site}</option>}
          {sites.map((s) => (
            <option key={s.domain} value={s.domain}>
              {s.domain}
            </option>
          ))}
        </select>
        {site && (
          <IconButton label="Show all sites" size="sm" onClick={() => setSite(null)}>
            <X size={13} />
          </IconButton>
        )}
      </label>
    </div>
  );

  const subtitle = 'Counted from your recorded visits. Kept on this device only.';

  if (visits.length === 0 || shown.length === 0) {
    return (
      <PageShell title="Browsing Insights" subtitle={subtitle} toolbar={toolbar}>
        <Panel>
          <EmptyState
            icon={<BarChart3 size={22} />}
            title={visits.length === 0 ? 'Nothing to measure yet' : 'No visits in this range'}
            body={
              visits.length === 0
                ? 'Visit some pages and ORBIS will summarise where you have been.'
                : 'Choose a longer range, or all sites, to see more.'
            }
          />
        </Panel>
      </PageShell>
    );
  }

  const maxDomain = i.topDomains[0]?.count ?? 1;
  const totalNav = i.navigationTypes.reduce((n, t) => n + t.count, 0);
  const peak = hours.indexOf(Math.max(...hours));
  const longest = runs.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a), runs[0]);

  return (
    <PageShell title="Browsing Insights" subtitle={subtitle} toolbar={toolbar}>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Pages visited" value={i.totalPages} />
        <Stat
          label={site ? 'Site' : 'Unique sites'}
          value={site ? 1 : i.uniqueDomains}
          sub={site ?? undefined}
        />
        <Stat
          label="Sittings"
          value={runs.length}
          sub={`longest ${spanLabel(longest.end - longest.start)}, ${longest.pages} pages`}
        />
        <Stat label="Busiest hour" value={hourLabel(peak)} sub={`${hours[peak]} visits`} />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Panel title={range === 'today' ? 'Today' : 'By day'} hint={`${i.totalPages} visits`}>
          {range === 'today' ? (
            <p className="px-5 py-6 text-small text-text-dim">
              {i.totalPages} {i.totalPages === 1 ? 'visit' : 'visits'} so far today, in{' '}
              {runs.length} {runs.length === 1 ? 'sitting' : 'sittings'}. The hour chart shows when.
            </p>
          ) : (
            <Bars
              values={days.map((d) => d.count)}
              labels={days.map((d) =>
                new Date(d.day).toLocaleDateString([], { month: 'short', day: 'numeric' }),
              )}
              ticks={[0, days.length - 1]}
            />
          )}
        </Panel>
        <Panel title="By hour of day" hint="local time">
          <Bars
            values={hours}
            labels={hours.map((_, h) => hourLabel(h))}
            ticks={[0, 6, 12, 18, 23]}
          />
        </Panel>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Panel title="Most visited" hint="choose one to filter">
          <ul className="space-y-1 px-2 py-2">
            {i.topDomains.map((d) => (
              <li key={d.domain}>
                <button
                  type="button"
                  onClick={() => setSite(site === d.domain ? null : d.domain)}
                  aria-pressed={site === d.domain}
                  className="w-full rounded-control px-2 py-1.5 text-left hover:bg-fill-strong/60"
                >
                  <span className="mb-1 flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 truncate text-small text-text">{d.domain}</span>
                    <span className="shrink-0 text-tiny tabular-nums text-text-faint">
                      {d.count}
                    </span>
                  </span>
                  <Meter value={d.count} total={maxDomain} />
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="How you navigated" hint={`${totalNav} navigations`}>
          <ul className="space-y-3 px-4 py-3.5">
            {i.navigationTypes.map((t) => (
              <li key={t.type}>
                <div className="mb-1 flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate text-small text-text">
                    {navigationLabel(t.type)}
                  </span>
                  <span className="shrink-0 text-tiny tabular-nums text-text-faint">{t.count}</span>
                </div>
                <Meter value={t.count} total={totalNav} tone="dim" />
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Recent sittings" hint="no gap over 30 minutes" className="sm:col-span-2">
          <ul className="divide-y divide-line-soft">
            {runs.slice(0, 6).map((r) => (
              <li key={r.start} className="flex items-baseline gap-3 px-5 py-2.5 text-small">
                <span className="w-40 shrink-0 text-text">
                  {new Date(r.start).toLocaleDateString([], {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}
                  {', '}
                  {new Date(r.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <span className="flex-1 text-text-dim">
                  {r.pages} {r.pages === 1 ? 'page' : 'pages'}
                </span>
                <span className="tabular-nums text-text-faint">
                  {r.pages > 1 ? `first to last visit ${spanLabel(r.end - r.start)}` : 'one visit'}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <p className="mt-4 text-small leading-relaxed text-text-faint">
        Everything here is worked out on this device from your history; clearing history clears it.
        No time-on-site figure appears: ORBIS records when a page was visited but not when it was
        left, so a duration would be an estimate presented as a measurement.
      </p>
    </PageShell>
  );
}

/** A single-series column chart. Each column's height is its real share of the largest. */
function Bars({ values, labels, ticks }: { values: number[]; labels: string[]; ticks: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <div className="px-5 pb-3 pt-4">
      <div className="flex h-28 items-end gap-[2px]" role="list">
        {values.map((v, k) => (
          <div
            key={k}
            role="listitem"
            aria-label={`${labels[k]}: ${v}`}
            title={`${labels[k]}: ${v} ${v === 1 ? 'visit' : 'visits'}`}
            className="group flex h-full min-w-0 flex-1 items-end"
          >
            <div
              className={[
                'w-full rounded-t-[3px]',
                v > 0 ? 'bg-accent/70 group-hover:bg-accent' : 'bg-fill-strong',
              ].join(' ')}
              style={{ height: v > 0 ? `${Math.max(4, (v / max) * 100)}%` : '2px' }}
            />
          </div>
        ))}
      </div>
      <div className="relative mt-1.5 h-4 text-micro text-text-faint">
        {ticks.map((k) => (
          <span
            key={k}
            className="absolute -translate-x-1/2 whitespace-nowrap first:translate-x-0 last:-translate-x-full"
            style={{ left: `${((k + 0.5) / values.length) * 100}%` }}
          >
            {labels[k]}
          </span>
        ))}
      </div>
    </div>
  );
}

function hourLabel(h: number): string {
  return new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' });
}

function spanLabel(ms: number): string {
  const m = Math.round(ms / 60_000);
  if (m < 1) return 'under a minute';
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}
