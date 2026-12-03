import {
  BarChart3,
  Bookmark,
  ChevronLeft,
  Clock,
  GitBranch,
  History,
  Layers,
  PanelLeft,
  Settings,
  Share2,
  Sparkles,
  SquareSplitHorizontal,
  Timer,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { BrowserState } from '../../shared/types';
import type { Destination } from '../lib/destinations';
import { IconButton } from './ui';

/**
 * The left rail.
 *
 * Hierarchy is deliberate and three-tiered: the workspace identity sits at the
 * top, the destinations that are wired to real engine data sit in the primary
 * group, and the destinations with no engine support sit below a divider,
 * visibly marked as planned. Nothing in the planned group is clickable, because
 * a control that looks live and does nothing is worse than an honest one that
 * says it is not ready.
 */

interface Props {
  state: BrowserState;
  active: Destination;
  collapsed: boolean;
  onNavigate: (d: Destination) => void;
  onToggleCollapse: () => void;
}

interface Item {
  id: Destination;
  label: string;
  icon: ReactNode;
}

const LIVE: Item[] = [
  { id: 'start', label: 'Start', icon: <PanelLeft size={15} /> },
  { id: 'history', label: 'History', icon: <History size={15} /> },
  { id: 'visual-history', label: 'Visual History', icon: <Share2 size={15} /> },
  { id: 'tab-map', label: 'Tab Relationships', icon: <GitBranch size={15} /> },
  { id: 'insights', label: 'Insights', icon: <BarChart3 size={15} /> },
  { id: 'settings', label: 'Settings', icon: <Settings size={15} /> },
];

/** Destinations with no engine support yet. Shown, disabled, labelled. */
const PLANNED: { label: string; icon: ReactNode }[] = [
  { label: 'Workspaces', icon: <Layers size={15} /> },
  { label: 'Bookmarks', icon: <Bookmark size={15} /> },
  { label: 'Time Machine', icon: <Clock size={15} /> },
  { label: 'Split View', icon: <SquareSplitHorizontal size={15} /> },
  { label: 'Focus Mode', icon: <Timer size={15} /> },
  { label: 'Research Assistant', icon: <Sparkles size={15} /> },
];

export function Sidebar({ state, active, collapsed, onNavigate, onToggleCollapse }: Props) {
  const width = collapsed ? 'w-[52px]' : 'w-[216px]';

  return (
    <nav
      aria-label="ORBIS navigation"
      className={[
        'flex shrink-0 flex-col border-r border-line-soft bg-surface',
        width,
        'transition-[width] duration-150 ease-out',
      ].join(' ')}
    >
      <div className="drag-region flex h-11 shrink-0 items-center gap-2 px-3 pl-[86px]">
        {!collapsed && (
          <span className="truncate text-small font-semibold tracking-[0.2em] text-text">
            ORBIS
          </span>
        )}
      </div>

      {/* Workspace identity. One workspace exists today; the switcher arrives
          with the workspace engine, so this reads as a label, not a control. */}
      <div className={['px-2 pb-2', collapsed ? '' : 'px-3'].join(' ')}>
        <div
          className={[
            'flex items-center gap-2 rounded-[var(--radius-control)] px-2 py-1.5',
            'bg-raised ring-1 ring-line-soft',
          ].join(' ')}
          title="Personal workspace — switching between workspaces is planned"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden />
          {!collapsed && (
            <>
              <span className="truncate text-tiny text-text">Personal</span>
              <span className="ml-auto text-micro tabular-nums text-text-faint">
                {state.tabOrder.length}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        <ul className="space-y-0.5">
          {LIVE.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active === item.id ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                className={[
                  'flex w-full items-center gap-2.5 rounded-[var(--radius-control)] px-2 py-1.5 text-tiny',
                  collapsed ? 'justify-center' : '',
                  active === item.id
                    ? 'bg-accent/12 text-text ring-1 ring-accent/25'
                    : 'text-text-dim hover:bg-raised hover:text-text',
                ].join(' ')}
              >
                {/* flex, not inline: with the label hidden, an inline span collapses to
                    a short line box and the collapsed icons crowd together. */}
                <span
                  className={['flex shrink-0', active === item.id ? 'text-accent-soft' : ''].join(' ')}
                >
                  {item.icon}
                </span>
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            </li>
          ))}
        </ul>

        <div className="my-3 border-t border-line-soft" />

        {!collapsed && (
          <p className="px-2 pb-1.5 text-micro font-medium uppercase tracking-[0.1em] text-text-faint">
            Planned
          </p>
        )}
        <ul className="space-y-0.5">
          {PLANNED.map((item) => (
            <li key={item.label}>
              <div
                aria-disabled="true"
                title={`${item.label} — not implemented yet`}
                className={[
                  'flex w-full cursor-not-allowed items-center gap-2.5 rounded-[var(--radius-control)] px-2 py-1.5 text-tiny',
                  'text-text-faint/55',
                  collapsed ? 'justify-center' : '',
                ].join(' ')}
              >
                {item.icon}
                {!collapsed && (
                  <>
                    <span className="truncate">{item.label}</span>
                    <span className="ml-auto h-1 w-1 rounded-full bg-text-faint/40" aria-hidden />
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="shrink-0 border-t border-line-soft p-2">
        <IconButton
          label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          size="sm"
          onClick={onToggleCollapse}
          className={collapsed ? 'mx-auto' : ''}
        >
          <ChevronLeft
            size={14}
            className={collapsed ? 'rotate-180 transition-transform' : 'transition-transform'}
          />
        </IconButton>
      </div>
    </nav>
  );
}
