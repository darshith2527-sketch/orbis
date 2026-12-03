import { GitBranch } from 'lucide-react';
import { useMemo } from 'react';
import type { BrowserState } from '../../shared/types';
import { buildTabGraph } from '../lib/derive';
import { Badge, EmptyState } from '../components/ui';
import { PageShell } from '../components/PageShell';

/**
 * Tab Relationship Map — parent/child relationships between TABS.
 *
 * A node is a tab; an edge means "this tab was opened from that tab". The data
 * comes from `openerTabId`, recorded when a link with target=_blank or a
 * window.open creates a tab.
 *
 * Deliberately distinct from the Visual History Map, whose nodes are pages and
 * whose edges are navigations. Same infrastructure, different meaning.
 */
export function TabMapPage({
  state,
  onSwitch,
}: {
  state: BrowserState;
  onSwitch: (tabId: string) => void;
}) {
  const graph = useMemo(() => buildTabGraph(state), [state]);
  const hasRelationships = graph.edges.length > 0;

  return (
    <PageShell
      title="Tab Relationship Map"
      subtitle="Which tab opened which. A different graph from Visual History: these nodes are tabs, not pages."
    >
      {graph.nodes.length === 0 ? (
        <EmptyState icon={<GitBranch size={22} />} title="No tabs" />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Badge tone="accent">active tab</Badge>
            <Badge>{graph.roots.length} opened directly</Badge>
            <Badge>{graph.edges.length} opened from another tab</Badge>
          </div>

          <ul className="space-y-1">
            {graph.nodes.map((node) => (
              <li key={node.id} style={{ paddingLeft: `${node.depth * 26}px` }}>
                <button
                  type="button"
                  onClick={() => onSwitch(node.id)}
                  className={[
                    'flex w-full items-center gap-3 rounded-[var(--radius-panel)] px-3.5 py-2.5 text-left ring-1',
                    node.isActive
                      ? 'bg-accent/10 ring-accent/30'
                      : 'bg-surface ring-line-soft hover:bg-raised',
                  ].join(' ')}
                >
                  {node.depth > 0 && (
                    <span className="shrink-0 text-text-faint" aria-hidden>
                      <GitBranch size={12} />
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-tiny text-text">{node.title}</span>
                  <span className="shrink-0 text-micro text-text-faint">
                    {node.entryCount} {node.entryCount === 1 ? 'page' : 'pages'}
                  </span>
                  {node.parentId && (
                    <span className="shrink-0 text-micro text-text-faint/70">
                      from {state.tabs[node.parentId]?.title ?? node.parentId}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>

          {!hasRelationships && (
            <p className="mt-4 text-tiny leading-relaxed text-text-faint">
              Every tab here was opened directly, so there are no relationships to draw yet. Open a
              link in a new tab from a page — ORBIS records the opener and the tree appears.
            </p>
          )}
        </>
      )}
    </PageShell>
  );
}
