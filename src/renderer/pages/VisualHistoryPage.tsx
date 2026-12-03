import { Share2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { BrowserState } from '../../shared/types';
import { buildHistoryGraph, domainOf, formatTime, navigationLabel } from '../lib/derive';
import { Badge, EmptyState } from '../components/ui';
import { PageShell } from '../components/PageShell';

/**
 * Visual History Map — navigation relationships between PAGES.
 *
 * Every node is a page the engine recorded, and every edge is a transition that
 * actually happened, labelled with how it happened. No edge is inferred from
 * similarity or shared domain.
 *
 * This is NOT the Tab Relationship Map. That graph's nodes are tabs and its
 * edges mean "this tab opened that tab". Merging the two would destroy the
 * meaning of both.
 */
export function VisualHistoryPage({
  state,
  onOpen,
}: {
  state: BrowserState;
  onOpen: (url: string) => void;
}) {
  const [tabId, setTabId] = useState<string>(state.activeTabId ?? '');
  const tab = state.tabs[tabId] ?? (state.activeTabId ? state.tabs[state.activeTabId] : null);
  const graph = useMemo(() => buildHistoryGraph(tab ?? null), [tab]);

  const NODE_H = 56;
  const GAP = 26;
  const LEFT = 150;
  const height = graph.nodes.length * NODE_H + (graph.nodes.length - 1) * GAP + 40;

  return (
    <PageShell
      title="Visual History Map"
      subtitle="How you moved between pages in one tab. Each link is a navigation you actually made."
      toolbar={
        <select
          value={tab?.id ?? ''}
          onChange={(e) => setTabId(e.target.value)}
          aria-label="Choose a tab"
          className="h-8 rounded-control bg-raised px-2 text-small text-text ring-1 ring-line outline-none hover:ring-line-strong"
        >
          {state.tabOrder.map((id) => {
            const t = state.tabs[id];
            if (!t) return null;
            return (
              <option key={id} value={id}>
                {t.title} ({t.entries.length})
              </option>
            );
          })}
        </select>
      }
    >
      {graph.nodes.length === 0 ? (
        <EmptyState
          icon={<Share2 size={22} />}
          title="Nothing to map yet"
          body="Visit a few pages in this tab and the navigation path between them appears here."
        />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Badge tone="accent">● current page</Badge>
            <Badge>○ visited</Badge>
            <Badge tone="warn">◌ ahead — reachable with Forward</Badge>
          </div>

          <div className="overflow-x-auto rounded-panel bg-raised/85 p-4 ring-1 ring-line-soft">
            <svg
              viewBox={`0 0 760 ${height}`}
              width="100%"
              height={height}
              role="img"
              aria-label={`Navigation path of ${tab?.title}: ${graph.nodes.length} pages, ${graph.edges.length} navigations`}
            >
              <defs>
                <marker
                  id="vh-arrow"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto-start-reverse"
                >
                  <path d="M0 0L10 5L0 10z" fill="var(--color-line-strong)" />
                </marker>
              </defs>

              {graph.edges.map((edge, i) => {
                const y1 = 20 + i * (NODE_H + GAP) + NODE_H;
                const y2 = 20 + (i + 1) * (NODE_H + GAP);
                return (
                  <g key={`${edge.from}-${edge.to}`}>
                    <path
                      d={`M${LEFT + 18} ${y1}V${y2}`}
                      fill="none"
                      stroke="var(--color-line-strong)"
                      strokeWidth="1.25"
                      markerEnd="url(#vh-arrow)"
                    />
                    <text
                      x={LEFT + 30}
                      y={(y1 + y2) / 2 + 3}
                      fontSize="10"
                      fill="var(--color-text-faint)"
                    >
                      {navigationLabel(edge.via)}
                    </text>
                  </g>
                );
              })}

              {graph.nodes.map((node, i) => {
                const y = 20 + i * (NODE_H + GAP);
                const stroke = node.isCurrent
                  ? 'var(--color-accent)'
                  : node.isAhead
                    ? 'var(--color-line)'
                    : 'var(--color-line-strong)';
                return (
                  <g
                    key={node.id}
                    onClick={() => onOpen(node.url)}
                    style={{ cursor: 'pointer' }}
                    opacity={node.isAhead ? 0.55 : 1}
                  >
                    <title>{`${node.url} · visited ${formatTime(node.visitedAt)}`}</title>
                    <rect
                      x={LEFT - 110}
                      y={y}
                      width={560}
                      height={NODE_H}
                      rx="8"
                      fill={node.isCurrent ? 'var(--color-accent)' : 'var(--color-raised)'}
                      fillOpacity={node.isCurrent ? 0.12 : 1}
                      stroke={stroke}
                      strokeWidth={node.isCurrent ? 1.75 : 1}
                    />
                    <text
                      x={LEFT - 94}
                      y={y + 23}
                      fontSize="12.5"
                      fontWeight="600"
                      fill="var(--color-text)"
                    >
                      {truncate(node.title, 48)}
                    </text>
                    <text x={LEFT - 94} y={y + 41} fontSize="10.5" fill="var(--color-text-faint)">
                      {truncate(domainOf(node.url), 40)} · {formatTime(node.visitedAt)}
                    </text>
                    <text
                      x={LEFT + 430}
                      y={y + 23}
                      fontSize="10"
                      textAnchor="end"
                      fill="var(--color-text-faint)"
                    >
                      #{node.index + 1}
                    </text>
                    {node.isCurrent && (
                      <text
                        x={LEFT + 430}
                        y={y + 41}
                        fontSize="10"
                        textAnchor="end"
                        fill="var(--color-accent-soft)"
                      >
                        current
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <p className="mt-3 text-small leading-relaxed text-text-faint">
            This shows the path as it stands now. When you go back and visit somewhere new, the
            pages you had gone forward into are discarded by the engine — so they cannot appear
            here, and nothing is reconstructed to fill the gap.
          </p>
        </>
      )}
    </PageShell>
  );
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
