import {
  ArrowRight,
  BarChart3,
  ChevronRight,
  Clock,
  Command,
  GitBranch,
  History,
  Plus,
  Search,
  Share2,
  SquarePlus,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { BrowserState } from '../../shared/types';
import { dailyVisits, domainOf, recentSites, type DayCount } from '../lib/derive';
import type { Destination } from '../lib/destinations';
import { useVisits } from '../lib/useVisits';
import { OrbisLogo, SiteIcon } from '../components/Brand';
import { ParticleOrb } from '../components/ParticleOrb';
import { WS_DOT } from '../components/WorkspaceSwitcher';

/**
 * The start page.
 *
 * A hero with the search field and site shortcuts, then three cards: actions
 * that work, the last seven days of browsing, and recent sites. Every number
 * is counted from recorded visits. There is no "time spent": ORBIS records when
 * a page was opened, not when it was left, so a duration would be invented.
 */

interface Shortcut {
  label: string;
  url: string;
}

const DEFAULT_SHORTCUTS: Shortcut[] = [
  { label: 'Google', url: 'https://www.google.com' },
  { label: 'YouTube', url: 'https://www.youtube.com' },
  { label: 'GitHub', url: 'https://github.com' },
  { label: 'Notion', url: 'https://www.notion.so' },
  { label: 'Discord', url: 'https://discord.com' },
];
const SHORTCUTS_KEY = 'orbis.shortcuts';
const MAX_CUSTOM = 5;

export function StartPage({
  state,
  onNavigate,
  onGo,
  onOpenCommand,
}: {
  state: BrowserState;
  onNavigate: (url: string) => void;
  onGo: (d: Destination) => void;
  onOpenCommand: () => void;
}) {
  const [value, setValue] = useState('');
  const entries = useVisits(state);
  const week = useMemo(() => dailyVisits(entries, 7), [entries]);
  const recent = useMemo(() => recentSites(entries, 4), [entries]);

  return (
    <div className="orbis-page-in relative h-full overflow-y-auto bg-bg">
      <HeroBackdrop />

      <div className="absolute right-6 top-5 z-10 flex items-center gap-2 rounded-full bg-fill px-3.5 py-1.5 text-small text-text ring-1 ring-line backdrop-blur-md">
        <span
          className={`h-2 w-2 rounded-full ${WS_DOT[state.workspaces[state.activeWorkspaceId]?.color ?? 'violet']}`}
          aria-hidden
        />
        {state.workspaces[state.activeWorkspaceId]?.name}
      </div>

      <div className="relative mx-auto flex max-w-[1180px] flex-col items-center px-8 pb-10 pt-[clamp(96px,16vh,168px)]">
        <div className="relative flex flex-col items-center">
          <ParticleOrb className="pointer-events-none absolute left-1/2 top-1/2 h-[clamp(300px,40vh,440px)] w-[clamp(300px,40vh,440px)] -translate-x-1/2 -translate-y-1/2" />
          <div className="relative flex items-center gap-4">
            <OrbisLogo size={64} />
            <h1 className="text-hero font-light leading-none tracking-[0.22em] text-text [text-shadow:0_2px_24px_var(--color-bg)]">
              ORBIS
            </h1>
          </div>
          <p className="relative mt-3 text-lg text-text-dim [text-shadow:0_1px_12px_var(--color-bg)]">
            The web, connected.
          </p>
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
          className="mt-9 w-full max-w-[780px]"
        >
          <div className="flex h-[58px] items-center gap-3 rounded-full bg-raised/70 pl-6 pr-2 ring-1 ring-line backdrop-blur-xl transition focus-within:ring-accent/70">
            <Search size={20} className="shrink-0 text-text-dim" aria-hidden />
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Search the web or enter an address…"
              aria-label="Search the web or enter an address"
              spellCheck={false}
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent text-lg text-text outline-none placeholder:text-text-faint"
            />
            <button
              type="submit"
              aria-label="Go"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-gradient text-text shadow-glow hover:brightness-110"
            >
              <ArrowRight size={18} />
            </button>
          </div>
        </form>

        <Shortcuts onNavigate={onNavigate} />

        <div className="mt-12 grid w-full gap-5 lg:grid-cols-[1fr_1.35fr_1.05fr]">
          <Card icon={<Zap size={18} className="text-accent-soft" />} title="Quick Access">
            <div className="space-y-1.5">
              <QuickRow
                icon={<Command size={17} />}
                label="Open Command Center"
                kbd="⌘K"
                onClick={onOpenCommand}
              />
              <QuickRow
                icon={<SquarePlus size={17} />}
                label="New tab"
                kbd="⌘T"
                onClick={() => void window.orbis.newTab()}
              />
              <QuickRow
                icon={<History size={17} />}
                label="View History"
                onClick={() => onGo('history')}
              />
              <QuickRow
                icon={<Share2 size={17} />}
                label="Visual History Map"
                onClick={() => onGo('visual-history')}
              />
              <QuickRow
                icon={<GitBranch size={17} />}
                label="Tab Relationships"
                onClick={() => onGo('tab-map')}
              />
            </div>
          </Card>

          <Card
            icon={<BarChart3 size={18} className="text-accent-soft" />}
            title="Your Browsing Activity"
            aside={<span className="text-small text-text-dim">Last 7 days</span>}
          >
            <Activity week={week} entries={entries} openTabs={state.tabOrder.length} />
          </Card>

          <Card
            icon={<Clock size={18} className="text-accent-soft" />}
            title="Recent Sites"
            aside={
              <button
                type="button"
                onClick={() => onGo('history')}
                className="flex items-center gap-1 text-small text-accent-soft hover:text-text"
              >
                See all <ArrowRight size={13} />
              </button>
            }
          >
            {recent.length === 0 ? (
              <p className="py-6 text-center text-small text-text-faint">
                Sites you visit will appear here.
              </p>
            ) : (
              <ul className="space-y-1">
                {recent.map((s) => (
                  <li key={s.domain}>
                    <button
                      type="button"
                      onClick={() => onNavigate(s.url)}
                      title={s.url}
                      className="flex w-full items-center gap-3 rounded-row px-2 py-1.5 text-left hover:bg-fill"
                    >
                      <SiteIcon domain={s.domain} size={34} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-medium text-text">
                          {s.title}
                        </span>
                        <span className="block truncate text-tiny text-text-dim">{s.domain}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

/** Night sky over violet mountains, drawn in CSS and SVG: no image asset. */
function HeroBackdrop() {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 h-[620px] overflow-hidden"
      aria-hidden
    >
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,#2a1f4a_0%,#171127_45%,#0a0911_100%)]" />
      <div className="absolute left-1/2 top-[300px] h-[260px] w-[900px] -translate-x-1/2 rounded-full bg-[#b45cc8]/25 blur-[90px]" />
      <svg
        className="absolute inset-x-0 bottom-0 h-[360px] w-full"
        viewBox="0 0 1440 360"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="orbis-m1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#5b4486" stopOpacity="0.55" />
            <stop offset="1" stopColor="#1a1430" stopOpacity="0.2" />
          </linearGradient>
          <linearGradient id="orbis-m2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3b2d5e" stopOpacity="0.85" />
            <stop offset="1" stopColor="#120e1f" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="orbis-m3" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1d1630" />
            <stop offset="1" stopColor="#0a0911" />
          </linearGradient>
        </defs>
        <path
          d="M0 170 L120 120 L230 150 L360 70 L470 130 L590 90 L720 40 L840 110 L960 80 L1080 130 L1200 60 L1320 120 L1440 90 L1440 360 L0 360Z"
          fill="url(#orbis-m1)"
        />
        <path
          d="M0 230 C140 180 220 200 330 160 C450 120 540 190 660 170 C790 150 860 100 990 150 C1110 195 1200 140 1310 165 C1380 180 1420 175 1440 170 L1440 360 L0 360Z"
          fill="url(#orbis-m2)"
        />
        <path
          d="M0 300 C180 260 300 285 450 255 C620 222 760 280 920 262 C1080 245 1220 270 1440 250 L1440 360 L0 360Z"
          fill="url(#orbis-m3)"
        />
      </svg>
    </div>
  );
}

function Shortcuts({ onNavigate }: { onNavigate: (url: string) => void }) {
  const [custom, setCustom] = useState<Shortcut[]>(() => {
    try {
      const raw = JSON.parse(window.localStorage.getItem(SHORTCUTS_KEY) ?? '[]');
      return Array.isArray(raw)
        ? raw.filter((s) => typeof s?.label === 'string' && typeof s?.url === 'string')
        : [];
    } catch {
      return [];
    }
  });
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    window.localStorage.setItem(SHORTCUTS_KEY, JSON.stringify(custom));
  }, [custom]);

  const add = () => {
    const raw = draft.trim();
    if (!raw) return;
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const domain = domainOf(url);
    if (!domain.includes('.')) return;
    const label = domain.split('.')[0];
    setCustom((c) => [...c, { label: label.charAt(0).toUpperCase() + label.slice(1), url }]);
    setDraft('');
    setAdding(false);
  };

  return (
    <div className="mt-9 flex flex-col items-center">
      <ul className="flex flex-wrap justify-center gap-x-7 gap-y-4">
        {DEFAULT_SHORTCUTS.map((s) => (
          <ShortcutTile key={s.url} shortcut={s} onOpen={onNavigate} />
        ))}
        {custom.map((s, i) => (
          <ShortcutTile
            key={`${s.url}-${i}`}
            shortcut={s}
            onOpen={onNavigate}
            onRemove={() => setCustom((c) => c.filter((_, j) => j !== i))}
          />
        ))}
        {custom.length < MAX_CUSTOM && (
          <li>
            <button
              type="button"
              onClick={() => setAdding((a) => !a)}
              className="group flex w-[72px] flex-col items-center gap-2"
            >
              <span className="grid h-[64px] w-[64px] place-items-center rounded-panel bg-fill text-accent-soft ring-1 ring-line backdrop-blur-md transition group-hover:-translate-y-0.5 group-hover:bg-fill-strong">
                <Plus size={24} />
              </span>
              <span className="text-base text-text">Add Site</span>
            </button>
          </li>
        )}
      </ul>

      {adding && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
          className="mt-4 flex items-center gap-2 rounded-full bg-raised/80 p-1.5 pl-4 ring-1 ring-line backdrop-blur-xl"
        >
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="example.com"
            aria-label="Site address"
            spellCheck={false}
            className="w-56 bg-transparent text-small text-text outline-none placeholder:text-text-faint"
          />
          <button
            type="submit"
            className="rounded-full bg-accent/80 px-3.5 py-1.5 text-small font-medium text-text hover:bg-accent"
          >
            Add
          </button>
          <button
            type="button"
            onClick={() => setAdding(false)}
            className="rounded-full px-2.5 py-1.5 text-small text-text-dim hover:text-text"
          >
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}

function ShortcutTile({
  shortcut,
  onOpen,
  onRemove,
}: {
  shortcut: Shortcut;
  onOpen: (url: string) => void;
  onRemove?: () => void;
}) {
  return (
    <li className="group relative">
      <button
        type="button"
        onClick={() => onOpen(shortcut.url)}
        title={shortcut.url}
        className="flex w-[72px] flex-col items-center gap-2"
      >
        <span className="grid h-[64px] w-[64px] place-items-center rounded-panel bg-fill-strong ring-1 ring-line backdrop-blur-md transition group-hover:-translate-y-0.5 group-hover:bg-fill-strong">
          <SiteIcon domain={domainOf(shortcut.url)} size={34} />
        </span>
        <span className="max-w-full truncate text-base text-text">{shortcut.label}</span>
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${shortcut.label}`}
          className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-overlay text-text-dim opacity-0 ring-1 ring-line-strong hover:text-text group-hover:opacity-100"
        >
          <X size={11} />
        </button>
      )}
    </li>
  );
}

function Card({
  icon,
  title,
  aside,
  children,
}: {
  icon: ReactNode;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-panel bg-raised/85 p-5 ring-1 ring-line-soft backdrop-blur-xl">
      <header className="mb-4 flex items-center gap-2.5">
        {icon}
        <h2 className="text-lg font-semibold text-text">{title}</h2>
        {aside && <div className="ml-auto">{aside}</div>}
      </header>
      {children}
    </section>
  );
}

function QuickRow({
  icon,
  label,
  kbd,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  kbd?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-row bg-fill px-3.5 py-2 text-left text-base text-text ring-1 ring-line-soft hover:bg-fill-strong"
    >
      <span className="text-accent-soft">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {kbd ? (
        <kbd className="rounded-md bg-fill-strong px-1.5 py-0.5 font-sans text-tiny text-text-dim">
          {kbd}
        </kbd>
      ) : (
        <ChevronRight size={15} className="text-text-faint" />
      )}
    </button>
  );
}

function Activity({
  week,
  entries,
  openTabs,
}: {
  week: DayCount[];
  entries: { url: string; visitedAt: number }[];
  openTabs: number;
}) {
  const total = week.reduce((n, d) => n + d.count, 0);
  const since = week[0]?.day ?? 0;
  const sites = new Set(entries.filter((e) => e.visitedAt >= since).map((e) => domainOf(e.url)))
    .size;

  return (
    <div>
      <div className="grid grid-cols-3 text-center">
        <Stat value={total} label="Pages Visited" />
        <Stat value={sites} label="Sites Visited" />
        <Stat value={openTabs} label="Open Tabs" />
      </div>
      <Sparkline week={week} />
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <div className="text-display font-semibold tabular-nums leading-tight text-text">{value}</div>
      <div className="mt-0.5 text-small text-text-dim">{label}</div>
    </div>
  );
}

/** Visits per day as a smooth line. Flat at zero when there is nothing to show. */
function Sparkline({ week }: { week: DayCount[] }) {
  const w = 460;
  const h = 96;
  const pad = 10;
  const max = Math.max(1, ...week.map((d) => d.count));
  const pts = week.map((d, i) => ({
    x: pad + (i * (w - pad * 2)) / Math.max(1, week.length - 1),
    y: h - pad - (d.count / max) * (h - pad * 2),
  }));
  // Catmull-Rom through the points, as cubic Béziers.
  let line = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    // Clamped so the curve never overshoots below zero or above the peak.
    const clampY = (y: number) => Math.min(h - pad, Math.max(pad, y));
    const c1 = `${p1.x + (p2.x - p0.x) / 6},${clampY(p1.y + (p2.y - p0.y) / 6)}`;
    const c2 = `${p2.x - (p3.x - p1.x) / 6},${clampY(p2.y - (p3.y - p1.y) / 6)}`;
    line += ` C${c1} ${c2} ${p2.x},${p2.y}`;
  }
  const area = `${line} L${pts[pts.length - 1].x},${h} L${pts[0].x},${h}Z`;
  const day = (t: number) => new Date(t).toLocaleDateString(undefined, { weekday: 'short' });

  return (
    <div className="mt-3">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-[96px] w-full"
        preserveAspectRatio="none"
        aria-hidden
      >
        <defs>
          <linearGradient id="orbis-spark-line" x1="0" x2="1">
            <stop offset="0" stopColor="#6d28d9" />
            <stop offset="1" stopColor="#a78bfa" />
          </linearGradient>
          <linearGradient id="orbis-spark-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8b5cf6" stopOpacity="0.25" />
            <stop offset="1" stopColor="#8b5cf6" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#orbis-spark-area)" />
        <path
          d={line}
          fill="none"
          stroke="url(#orbis-spark-line)"
          strokeWidth="2.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="mt-1 flex justify-between px-1 text-micro text-text-faint">
        {week.map((d) => (
          <span key={d.day} title={`${d.count} ${d.count === 1 ? 'visit' : 'visits'}`}>
            {day(d.day)}
          </span>
        ))}
      </div>
    </div>
  );
}
