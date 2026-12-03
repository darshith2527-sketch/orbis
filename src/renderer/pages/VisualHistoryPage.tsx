import {
  Crosshair,
  ExternalLink,
  Globe,
  Maximize2,
  Minus,
  Plus,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { BrowserState } from '../../shared/types';
import { formatTime } from '../lib/derive';
import { useVisits } from '../lib/useVisits';
import {
  EDGE_KINDS,
  EDGE_LABELS,
  RANGE_LABELS,
  buildVisitGraph,
  layoutGraph,
  neighbours,
  rangeStart,
  type EdgeKind,
  type Layout,
  type Point,
  type Range,
  type VisitGraph,
} from '../lib/visitGraph';
import { Button, EmptyState, IconButton } from '../components/ui';
import { PageShell } from '../components/PageShell';

/**
 * Visual History Map — every page you visited, grouped by site, joined by the
 * navigations you actually made between them.
 *
 * Zoom with the wheel, pinch or the buttons; drag to pan; click a page to see
 * where you came from and went next; double-click (or Open) to load it. Focus
 * hides everything not one navigation away from the selection.
 *
 * This is NOT the Tab Relationship Map. That graph's nodes are tabs and its
 * edges mean "this tab opened that tab". Here the nodes are pages.
 */

const EDGE_COLOR: Record<EdgeKind, string> = {
  link: 'var(--color-accent-soft)',
  typed: 'var(--color-text-dim)',
  'new-tab': 'var(--color-ws-blue)',
  other: 'var(--color-text-faint)',
};

const MIN_ZOOM = 0.15;
const MAX_ZOOM = 4;
/** Below this zoom, page titles are hidden unless they matter to the selection. */
const LABEL_ZOOM = 0.6;
/** The details panel's width plus its margin (w-72 + right-3), in pixels. */
const DETAILS_WIDTH = 300;

interface View {
  x: number;
  y: number;
  k: number;
}

export function VisualHistoryPage({
  state,
  onOpen,
}: {
  state: BrowserState;
  onOpen: (url: string) => void;
}) {
  const visits = useVisits(state);
  const [range, setRange] = useState<Range>('all');
  const graph = useMemo(
    () => buildVisitGraph(visits, state, rangeStart(range)),
    [visits, state, range],
  );
  const [maxSites, setMaxSites] = useState(24);
  const siteLimit = Math.min(maxSites, graph.sites.length);
  const layout = useMemo(() => layoutGraph(graph, siteLimit), [graph, siteLimit]);

  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState(false);
  const [hidden, setHidden] = useState<Set<EdgeKind>>(new Set());
  const [filter, setFilter] = useState('');

  // A selection that drops out of range or out of the shown sites is cleared.
  useEffect(() => {
    if (selected && !layout.pages[selected] && !layout.sites[selected]) setSelected(null);
  }, [layout, selected]);

  const linkCounts = useMemo(() => {
    const c: Record<EdgeKind, number> = { link: 0, typed: 0, 'new-tab': 0, other: 0 };
    for (const e of graph.edges) c[e.kind] += 1;
    return c;
  }, [graph]);

  if (graph.visits === 0) {
    return (
      <PageShell
        title="Visual History Map"
        subtitle={SUBTITLE}
        toolbar={<RangePicker range={range} onChange={setRange} />}
      >
        <EmptyState
          icon={<Share2 size={22} />}
          title={
            range === 'all'
              ? 'Nothing to map yet'
              : `No visits ${RANGE_LABELS[range].toLowerCase()}`
          }
          body="Visit a few pages and they appear here, joined by the navigations you make between them."
        />
      </PageShell>
    );
  }

  return (
    <PageShell
      wide
      title="Visual History Map"
      subtitle={SUBTITLE}
      toolbar={<RangePicker range={range} onChange={setRange} />}
    >
      <dl className="mb-4 flex flex-wrap gap-2">
        <Stat value={Object.keys(graph.pages).length} label="Pages" />
        <Stat value={graph.sites.length} label="Sites" />
        <Stat value={graph.edges.length} label="Navigations between pages" />
        <Stat value={graph.days} label={graph.days === 1 ? 'Day' : 'Days'} />
      </dl>

      <div className="flex h-[clamp(460px,70vh,860px)] gap-3">
        <PageList
          graph={graph}
          layout={layout}
          filter={filter}
          onFilter={setFilter}
          selected={selected}
          onSelect={setSelected}
        />
        <Canvas
          graph={graph}
          layout={layout}
          selected={selected}
          onSelect={setSelected}
          focus={focus && selected !== null}
          onFocus={setFocus}
          hidden={hidden}
          onOpen={onOpen}
          maxSites={siteLimit}
          totalSites={graph.sites.length}
          onMaxSites={setMaxSites}
        />
      </div>

      <div
        className="mt-3 flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Show navigations"
      >
        {EDGE_KINDS.map((kind) => {
          const off = hidden.has(kind);
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={!off}
              disabled={linkCounts[kind] === 0}
              onClick={() =>
                setHidden((h) => {
                  const next = new Set(h);
                  if (off) next.delete(kind);
                  else next.add(kind);
                  return next;
                })
              }
              title={off ? `Show: ${EDGE_LABELS[kind]}` : `Hide: ${EDGE_LABELS[kind]}`}
              className={[
                'inline-flex h-7 items-center gap-2 rounded-full px-3 text-small ring-1',
                linkCounts[kind] === 0
                  ? 'cursor-not-allowed text-text-faint/50 ring-line-soft'
                  : off
                    ? 'text-text-faint ring-line-soft hover:text-text-dim'
                    : 'bg-fill text-text-dim ring-line hover:text-text',
              ].join(' ')}
            >
              <span
                className="h-0.5 w-4 rounded-full"
                style={{ background: EDGE_COLOR[kind], opacity: off ? 0.3 : 1 }}
                aria-hidden
              />
              {EDGE_LABELS[kind]} ({linkCounts[kind]})
            </button>
          );
        })}
      </div>
    </PageShell>
  );
}

const SUBTITLE =
  'Every page you visited, grouped by site. A line is a navigation you actually made.';

function RangePicker({ range, onChange }: { range: Range; onChange: (r: Range) => void }) {
  return (
    <select
      value={range}
      onChange={(e) => onChange(e.target.value as Range)}
      aria-label="Time range"
      className="h-8 rounded-control bg-raised px-2 text-small text-text ring-1 ring-line outline-none hover:ring-line-strong"
    >
      {(Object.keys(RANGE_LABELS) as Range[]).map((r) => (
        <option key={r} value={r}>
          {RANGE_LABELS[r]}
        </option>
      ))}
    </select>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex items-baseline gap-1.5 rounded-full bg-raised px-3.5 py-1.5 ring-1 ring-line-soft">
      <dd className="text-small font-semibold tabular-nums text-text">{value}</dd>
      <dt className="text-small text-text-faint">{label}</dt>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function PageList({
  graph,
  layout,
  filter,
  onFilter,
  selected,
  onSelect,
}: {
  graph: VisitGraph;
  layout: Layout;
  filter: string;
  onFilter: (f: string) => void;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const q = filter.trim().toLowerCase();
  const rows = layout.shown
    .map((site) => {
      const pages = site.pages.filter((id) => {
        const p = graph.pages[id];
        return !q || p.title.toLowerCase().includes(q) || p.url.toLowerCase().includes(q);
      });
      return { site, pages };
    })
    .filter((r) => r.pages.length > 0 || (q && r.site.domain.includes(q)));

  return (
    <aside className="hidden w-64 shrink-0 flex-col overflow-hidden rounded-panel bg-raised ring-1 ring-line-soft lg:flex">
      <label className="m-2 flex h-8 items-center gap-2 rounded-control bg-fill px-2.5 ring-1 ring-line-soft focus-within:ring-accent/50">
        <Search size={13} className="text-text-faint" aria-hidden />
        <input
          value={filter}
          onChange={(e) => onFilter(e.target.value)}
          placeholder="Filter pages"
          aria-label="Filter pages"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-small text-text outline-none placeholder:text-text-faint"
        />
      </label>
      <ul className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2" aria-label="Pages by site">
        {rows.length === 0 && <li className="px-3 py-4 text-small text-text-faint">No matches.</li>}
        {rows.map(({ site, pages }) => (
          <li key={site.id} className="mt-1">
            <button
              type="button"
              onClick={() => onSelect(site.id)}
              aria-current={selected === site.id ? 'true' : undefined}
              className={[
                'flex h-7 w-full items-center gap-2 rounded-control px-2 text-left text-small font-medium',
                selected === site.id ? 'bg-accent/15 text-accent-soft' : 'text-text hover:bg-fill',
              ].join(' ')}
            >
              <Globe size={12} className="shrink-0 text-text-faint" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{site.domain}</span>
              <span className="text-tiny tabular-nums text-text-faint">{site.visits}</span>
            </button>
            <ul>
              {pages.map((id) => {
                const p = graph.pages[id];
                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => onSelect(id)}
                      title={p.url}
                      aria-current={selected === id ? 'true' : undefined}
                      className={[
                        'flex h-7 w-full items-center gap-2 rounded-control pl-6 pr-2 text-left text-small',
                        selected === id
                          ? 'bg-accent/15 text-accent-soft'
                          : 'text-text-dim hover:bg-fill hover:text-text',
                      ].join(' ')}
                    >
                      <span className="min-w-0 flex-1 truncate">{p.title}</span>
                      {p.visits > 1 && (
                        <span className="text-tiny tabular-nums text-text-faint">{p.visits}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/* ------------------------------------------------------------------ */

function Canvas({
  graph,
  layout,
  selected,
  onSelect,
  focus,
  onFocus,
  hidden,
  onOpen,
  maxSites,
  totalSites,
  onMaxSites,
}: {
  graph: VisitGraph;
  layout: Layout;
  selected: string | null;
  onSelect: (id: string | null) => void;
  focus: boolean;
  onFocus: (f: boolean) => void;
  hidden: Set<EdgeKind>;
  onOpen: (url: string) => void;
  maxSites: number;
  totalSites: number;
  onMaxSites: (n: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [animate, setAnimate] = useState(false);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(
    null,
  );

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) =>
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pos = useCallback(
    (id: string): Point | undefined => layout.pages[id] ?? layout.sites[id],
    [layout],
  );

  /** Frame every node, leaving room for labels. */
  const fit = useCallback(() => {
    if (!size.w || !size.h) return;
    const pts = [layout.hub, ...Object.values(layout.sites), ...Object.values(layout.pages)];
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const pad = 150;
    const minX = Math.min(...xs) - pad;
    const maxX = Math.max(...xs) + pad;
    const minY = Math.min(...ys) - pad / 2;
    const maxY = Math.max(...ys) + pad / 2;
    const k = clamp(Math.min(size.w / (maxX - minX), size.h / (maxY - minY)), MIN_ZOOM, 1.4);
    setAnimate(true);
    setView({
      k,
      x: size.w / 2 - ((minX + maxX) / 2) * k,
      y: size.h / 2 - ((minY + maxY) / 2) * k,
    });
  }, [layout, size]);

  // Frame the map when it first has a size and whenever what's drawn changes.
  const framed = useRef('');
  useEffect(() => {
    const key = `${size.w > 0}|${Object.keys(layout.pages).length}|${layout.shown.length}`;
    if (!size.w || framed.current === key) return;
    framed.current = key;
    fit();
  }, [fit, layout, size.w]);

  /** Bring a node to the centre, zooming in if the map is far out. */
  const centreOn = useCallback(
    (id: string) => {
      const p = pos(id);
      if (!p || !size.w) return;
      setAnimate(true);
      setView((v) => {
        const k = Math.max(v.k, 0.9);
        // Centre in the space left of the details panel.
        const free = size.w - DETAILS_WIDTH;
        const cx = free >= 160 ? free / 2 : size.w / 2;
        return { k, x: cx - p.x * k, y: size.h / 2 - p.y * k };
      });
    },
    [pos, size],
  );

  // Centre whatever gets selected from the list or the canvas.
  useEffect(() => {
    if (selected) centreOn(selected);
  }, [selected, centreOn]);

  const zoomAt = useCallback((factor: number, cx: number, cy: number, smooth: boolean) => {
    setAnimate(smooth);
    setView((v) => {
      const k = clamp(v.k * factor, MIN_ZOOM, MAX_ZOOM);
      const f = k / v.k;
      return { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
    });
  }, []);

  // Wheel zoom needs a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      // Pinch on a trackpad arrives as a wheel with ctrlKey and small deltas.
      const speed = e.ctrlKey ? 0.01 : 0.0018;
      zoomAt(Math.exp(-e.deltaY * speed), e.clientX - r.left, e.clientY - r.top, false);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* synthetic or already-released pointer */
    }
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    setAnimate(false);
    setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved) return;
    // A click, not a drag: select what's under the pointer, or clear.
    const hit = (e.target as Element).closest('[data-node]');
    const id = hit?.getAttribute('data-node') ?? null;
    if (id === '__hub') return;
    onSelect(id);
  };
  const onDoubleClick = (e: React.MouseEvent) => {
    const id = (e.target as Element).closest('[data-node]')?.getAttribute('data-node');
    const page = id ? graph.pages[id] : undefined;
    if (page) onOpen(page.url);
    else if (!id) {
      const r = box.current!.getBoundingClientRect();
      zoomAt(1.6, e.clientX - r.left, e.clientY - r.top, true);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    const step = 60;
    const handled = (() => {
      switch (e.key) {
        case '+':
        case '=':
          zoomAt(1.25, size.w / 2, size.h / 2, true);
          return true;
        case '-':
        case '_':
          zoomAt(0.8, size.w / 2, size.h / 2, true);
          return true;
        case '0':
          fit();
          return true;
        case 'Escape':
          if (focus) onFocus(false);
          else onSelect(null);
          return true;
        case 'Enter': {
          const p = selected ? graph.pages[selected] : undefined;
          if (p) onOpen(p.url);
          return !!p;
        }
        case 'ArrowLeft':
        case 'ArrowRight':
        case 'ArrowUp':
        case 'ArrowDown': {
          const dx = e.key === 'ArrowLeft' ? step : e.key === 'ArrowRight' ? -step : 0;
          const dy = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
          setAnimate(true);
          setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
          return true;
        }
        default:
          return false;
      }
    })();
    if (handled) e.preventDefault();
  };

  // What the selection touches: the selected page or site, the pages one
  // navigation away, and their sites.
  const lit = useMemo(() => {
    if (!selected) return null;
    const pages = new Set<string>();
    if (graph.pages[selected]) for (const id of neighbours(graph, selected)) pages.add(id);
    else {
      const site = layout.shown.find((s) => s.id === selected);
      for (const id of site?.pages ?? []) for (const n of neighbours(graph, id)) pages.add(n);
    }
    const sites = new Set<string>([selected]);
    for (const id of pages) sites.add(`s:${graph.pages[id].site}`);
    return { pages, sites };
  }, [selected, graph, layout.shown]);

  const showPage = (id: string) => !focus || !lit || lit.pages.has(id);
  const showSite = (id: string) => !focus || !lit || lit.sites.has(id);
  const dim = (on: boolean) => (lit && !on ? 0.18 : 1);

  // A small map labels every page at any zoom; a big one only once zoomed in.
  const few = Object.keys(layout.pages).length <= 40;
  const edges = graph.edges.filter(
    (e) => !hidden.has(e.kind) && layout.pages[e.from] && layout.pages[e.to],
  );

  return (
    <div className="relative min-w-0 flex-1 overflow-hidden rounded-panel bg-sunken ring-1 ring-line-soft">
      <div
        ref={box}
        tabIndex={0}
        role="application"
        aria-label={`History map: ${Object.keys(layout.pages).length} pages on ${layout.shown.length} sites. Drag to pan, scroll to zoom, plus and minus keys to zoom, 0 to fit.`}
        className="absolute inset-0 cursor-grab touch-none outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-accent/50"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onDoubleClick={onDoubleClick}
        onKeyDown={onKeyDown}
      >
        <svg width="100%" height="100%" className="select-none">
          <defs>
            <radialGradient id="vh-glow">
              <stop offset="0" stopColor="var(--color-accent)" stopOpacity="0.22" />
              <stop offset="1" stopColor="var(--color-accent)" stopOpacity="0" />
            </radialGradient>
            {EDGE_KINDS.map((k) => (
              <marker
                key={k}
                id={`vh-arrow-${k}`}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M0 1L9 5L0 9z" fill={EDGE_COLOR[k]} />
              </marker>
            ))}
          </defs>
          <g
            style={{
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
              transformOrigin: '0 0',
              transition: animate ? 'transform 280ms var(--ease-orbis)' : 'none',
            }}
          >
            <circle r={layout.shown.length > 1 ? 520 : 300} fill="url(#vh-glow)" />
            {layout.shown.length > 1 && (
              <circle r={210} fill="none" stroke="var(--color-line-soft)" strokeDasharray="2 6" />
            )}

            {/* Structure: you → site → page */}
            {layout.shown.map((site) => {
              const s = layout.sites[site.id];
              if (!showSite(site.id)) return null;
              return (
                <g key={site.id} opacity={dim(!!lit?.sites.has(site.id))}>
                  {layout.shown.length > 1 && (
                    <line
                      x1={0}
                      y1={0}
                      x2={s.x}
                      y2={s.y}
                      stroke="var(--color-line-strong)"
                      strokeWidth={1.4}
                    />
                  )}
                  {site.pages.map((id) => {
                    const p = layout.pages[id];
                    if (!p || !showPage(id)) return null;
                    return (
                      <line
                        key={id}
                        x1={s.x}
                        y1={s.y}
                        x2={p.x}
                        y2={p.y}
                        stroke="var(--color-line)"
                        strokeWidth={1}
                      />
                    );
                  })}
                </g>
              );
            })}

            {/* Navigations: curved through the middle, arrow at the destination */}
            {edges.map((e) => {
              if (!showPage(e.from) || !showPage(e.to)) return null;
              const a = layout.pages[e.from];
              const b = layout.pages[e.to];
              const on =
                !lit ||
                (lit.pages.has(e.from) &&
                  lit.pages.has(e.to) &&
                  (e.from === selected || e.to === selected || !graph.pages[selected!]));
              return (
                <path
                  key={`${e.from}>${e.to}`}
                  d={curve(a, b)}
                  fill="none"
                  stroke={EDGE_COLOR[e.kind]}
                  strokeWidth={Math.min(3.5, 1 + Math.log2(e.count) * 0.8) / Math.sqrt(view.k)}
                  strokeDasharray={e.kind === 'link' ? undefined : '5 5'}
                  opacity={on ? (lit ? 0.95 : 0.55) : 0.06}
                  markerEnd={`url(#vh-arrow-${e.kind})`}
                >
                  <title>{`${graph.pages[e.from].title} → ${graph.pages[e.to].title} · ${EDGE_LABELS[e.kind]}${e.count > 1 ? ` · ${e.count} times` : ''}`}</title>
                </path>
              );
            })}

            {/* Hub */}
            <g data-node="__hub" opacity={dim(false)}>
              <circle r={layout.hub.r + 10} fill="var(--color-accent)" opacity={0.15} />
              <circle r={layout.hub.r} fill="var(--color-text)" />
              <text y={4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--color-bg)">
                You
              </text>
            </g>

            {/* Sites */}
            {layout.shown.map((site) => {
              if (!showSite(site.id)) return null;
              const s = layout.sites[site.id];
              const isSel = selected === site.id;
              return (
                <g
                  key={site.id}
                  data-node={site.id}
                  className="cursor-pointer"
                  opacity={dim(!!lit?.sites.has(site.id))}
                >
                  <title>{`${site.domain} · ${site.pages.length} pages · ${site.visits} visits`}</title>
                  <circle cx={s.x} cy={s.y} r={s.r + 6} fill="transparent" />
                  <circle
                    cx={s.x}
                    cy={s.y}
                    r={s.r}
                    fill="var(--color-overlay)"
                    stroke={isSel ? 'var(--color-accent)' : 'var(--color-text-dim)'}
                    strokeWidth={isSel ? 3 : 2}
                  />
                  <Label
                    p={s}
                    gap={s.r + 7}
                    k={view.k}
                    weight={600}
                    size={13}
                    color="var(--color-text)"
                  >
                    {site.domain}
                  </Label>
                </g>
              );
            })}

            {/* Pages */}
            {layout.shown.flatMap((site) =>
              site.pages.map((id) => {
                const p = layout.pages[id];
                if (!p || !showPage(id)) return null;
                const page = graph.pages[id];
                const isSel = selected === id;
                const on = !lit || lit.pages.has(id);
                const labelled = isSel || (lit ? on : few || view.k >= LABEL_ZOOM);
                return (
                  <g key={id} data-node={id} className="cursor-pointer" opacity={dim(on)}>
                    <title>{`${page.title}\n${page.url}\n${page.visits} ${page.visits === 1 ? 'visit' : 'visits'} · last ${formatTime(page.lastAt)}`}</title>
                    <circle cx={p.x} cy={p.y} r={p.r + 8} fill="transparent" />
                    {page.isCurrent && (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={p.r + 6}
                        fill="none"
                        stroke="var(--color-accent)"
                        strokeWidth={1.5}
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={p.r}
                      fill={
                        isSel
                          ? 'var(--color-accent)'
                          : page.isOpen
                            ? 'var(--color-text)'
                            : 'var(--color-text-faint)'
                      }
                      stroke={isSel ? 'var(--color-accent-soft)' : 'var(--color-sunken)'}
                      strokeWidth={2}
                    />
                    {labelled && (
                      <Label
                        p={p}
                        gap={p.r + 6}
                        k={view.k}
                        size={11}
                        color={isSel ? 'var(--color-accent-soft)' : 'var(--color-text-dim)'}
                      >
                        {truncate(page.title, 34)}
                      </Label>
                    )}
                  </g>
                );
              }),
            )}
          </g>
        </svg>
      </div>

      {/* Top left: focus */}
      <div className="pointer-events-none absolute left-3 top-3 flex gap-2">
        <span className="pointer-events-auto">
          <Button
            size="sm"
            variant={focus ? 'accent' : 'subtle'}
            disabled={!selected}
            title={
              selected ? 'Show only what is one navigation away' : 'Select a page or site first'
            }
            onClick={() => onFocus(!focus)}
          >
            <Crosshair size={13} /> Focus
          </Button>
        </span>
      </div>

      {/* Top right: how many sites */}
      {totalSites > 1 && (
        <label className="absolute right-3 top-3 flex items-center gap-3 rounded-full bg-overlay/90 px-3.5 py-1.5 text-tiny font-medium uppercase tracking-[0.12em] text-text-faint ring-1 ring-line-soft backdrop-blur">
          Sites {maxSites}/{totalSites}
          <input
            type="range"
            min={1}
            max={totalSites}
            value={maxSites}
            onChange={(e) => onMaxSites(Number(e.target.value))}
            aria-label="How many sites to show, most visited first"
            className="w-24 accent-accent"
          />
        </label>
      )}

      {/* Bottom right: zoom */}
      <div className="absolute bottom-3 right-3 flex items-center gap-0.5 rounded-control bg-overlay/90 p-0.5 ring-1 ring-line-soft backdrop-blur">
        <IconButton
          label="Zoom out (−)"
          size="sm"
          onClick={() => zoomAt(0.8, size.w / 2, size.h / 2, true)}
          disabled={view.k <= MIN_ZOOM}
        >
          <Minus size={14} />
        </IconButton>
        <span className="w-11 text-center text-tiny tabular-nums text-text-dim">
          {Math.round(view.k * 100)}%
        </span>
        <IconButton
          label="Zoom in (+)"
          size="sm"
          onClick={() => zoomAt(1.25, size.w / 2, size.h / 2, true)}
          disabled={view.k >= MAX_ZOOM}
        >
          <Plus size={14} />
        </IconButton>
        <IconButton label="Fit to screen (0)" size="sm" onClick={fit}>
          <Maximize2 size={13} />
        </IconButton>
      </div>

      {selected && (
        <Details graph={graph} layout={layout} id={selected} onSelect={onSelect} onOpen={onOpen} />
      )}
    </div>
  );
}

/** A label on the outer side of a node, sized to stay readable at any zoom. */
function Label({
  p,
  gap,
  k,
  size,
  weight = 500,
  color,
  children,
}: {
  p: Point;
  gap: number;
  k: number;
  size: number;
  weight?: number;
  color: string;
  children: ReactNode;
}) {
  const right = Math.cos(p.angle) >= -0.01;
  const scale = 1 / Math.min(1, Math.max(0.55, k));
  const isCentre = p.x === 0 && p.y === 0;
  return (
    <text
      x={isCentre ? p.x : p.x + (right ? gap : -gap)}
      y={isCentre ? p.y + gap + size : p.y + size * 0.35 * scale}
      textAnchor={isCentre ? 'middle' : right ? 'start' : 'end'}
      fontSize={size * scale}
      fontWeight={weight}
      fill={color}
      stroke="var(--color-sunken)"
      strokeWidth={3 * scale}
      paintOrder="stroke"
    >
      {children}
    </text>
  );
}

function Details({
  graph,
  layout,
  id,
  onSelect,
  onOpen,
}: {
  graph: VisitGraph;
  layout: Layout;
  id: string;
  onSelect: (id: string | null) => void;
  onOpen: (url: string) => void;
}) {
  const page = graph.pages[id];
  const site = page ? undefined : layout.shown.find((s) => s.id === id);
  if (!page && !site) return null;

  const from = page ? graph.edges.filter((e) => e.to === id).sort((a, b) => b.count - a.count) : [];
  const to = page ? graph.edges.filter((e) => e.from === id).sort((a, b) => b.count - a.count) : [];

  return (
    <section
      aria-label={page ? `Page: ${page.title}` : `Site: ${site!.domain}`}
      className="orbis-pop-in absolute bottom-14 right-3 top-14 flex w-72 flex-col overflow-hidden rounded-panel bg-overlay/95 shadow-overlay ring-1 ring-line backdrop-blur"
    >
      <header className="flex items-start gap-2 border-b border-line-soft p-3.5">
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-md font-semibold leading-snug text-text">
            {page ? page.title : site!.domain}
          </h2>
          <p className="mt-1 break-all text-tiny text-text-faint">
            {page ? page.url : `${site!.pages.length} pages`}
          </p>
        </div>
        <IconButton label="Close details (Esc)" size="sm" onClick={() => onSelect(null)}>
          <X size={13} />
        </IconButton>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5 text-small">
        {page ? (
          <>
            <dl className="grid grid-cols-2 gap-2">
              <Fact label="Visits" value={String(page.visits)} />
              <Fact label="Site" value={page.site} />
              <Fact label="First" value={formatTime(page.firstAt)} />
              <Fact label="Last" value={formatTime(page.lastAt)} />
            </dl>
            <Links title="Came from" edges={from} side="from" graph={graph} onSelect={onSelect} />
            <Links title="Went to" edges={to} side="to" graph={graph} onSelect={onSelect} />
          </>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-2">
              <Fact label="Visits" value={String(site!.visits)} />
              <Fact label="Pages" value={String(site!.pages.length)} />
            </dl>
            <ul className="space-y-0.5">
              {site!.pages.map((pid) => (
                <li key={pid}>
                  <button
                    type="button"
                    onClick={() => onSelect(pid)}
                    className="flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left text-text-dim hover:bg-fill hover:text-text"
                  >
                    <span className="min-w-0 flex-1 truncate">{graph.pages[pid].title}</span>
                    <span className="text-tiny tabular-nums text-text-faint">
                      {graph.pages[pid].visits}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {page && (
        <footer className="border-t border-line-soft p-3">
          <Button variant="accent" className="w-full" onClick={() => onOpen(page.url)}>
            <ExternalLink size={14} /> Open page
          </Button>
        </footer>
      )}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-control bg-fill px-2.5 py-1.5">
      <dt className="text-tiny text-text-faint">{label}</dt>
      <dd className="truncate text-small text-text" title={value}>
        {value}
      </dd>
    </div>
  );
}

function Links({
  title,
  edges,
  side,
  graph,
  onSelect,
}: {
  title: string;
  edges: VisitGraph['edges'];
  side: 'from' | 'to';
  graph: VisitGraph;
  onSelect: (id: string) => void;
}) {
  return (
    <div>
      <h3 className="mb-1 text-tiny font-medium uppercase tracking-[0.12em] text-text-faint">
        {title}
      </h3>
      {edges.length === 0 ? (
        <p className="px-2 text-text-faint">
          {side === 'from' ? 'Nothing recorded — typed or opened directly.' : 'Nowhere yet.'}
        </p>
      ) : (
        <ul className="space-y-0.5">
          {edges.map((e) => {
            const other = graph.pages[side === 'from' ? e.from : e.to];
            return (
              <li key={other.id}>
                <button
                  type="button"
                  onClick={() => onSelect(other.id)}
                  title={`${EDGE_LABELS[e.kind]} · ${other.url}`}
                  className="flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left text-text-dim hover:bg-fill hover:text-text"
                >
                  <span
                    className="h-0.5 w-3 shrink-0 rounded-full"
                    style={{ background: EDGE_COLOR[e.kind] }}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 truncate">{other.title}</span>
                  {e.count > 1 && (
                    <span className="text-tiny tabular-nums text-text-faint">×{e.count}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** A curve that bows toward the centre, so links cross the middle rather than hug the rim. */
function curve(a: Point, b: Point): string {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const cx = mx * 0.35;
  const cy = my * 0.35;
  // Stop short of the destination node so the arrowhead is visible.
  const dx = b.x - cx;
  const dy = b.y - cy;
  const len = Math.hypot(dx, dy) || 1;
  const ex = b.x - (dx / len) * (b.r + 3);
  const ey = b.y - (dy / len) * (b.r + 3);
  return `M${a.x} ${a.y}Q${cx} ${cy} ${ex} ${ey}`;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
