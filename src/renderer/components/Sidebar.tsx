import {
  BarChart3,
  Bookmark,
  ChevronLeft,
  Clock,
  GitBranch,
  History,
  House,
  Settings,
  Share2,
  Sparkles,
  SquareSplitHorizontal,
  Timer,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { BrowserState } from '../../shared/types';
import type { Destination } from '../lib/destinations';
import { OrbisLogo } from './Brand';
import { IconButton } from './ui';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';

/**
 * The left rail.
 *
 * Brand at the top, the destinations wired to real engine data in the primary
 * group, and the destinations with no engine support below a divider, visibly
 * marked as coming soon. Nothing in that group is clickable, because a control
 * that looks live and does nothing is worse than an honest one that says it is
 * not ready. The workspace card at the bottom reports real tab counts.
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

const ICON = 18;

const LIVE: Item[] = [
  { id: 'start', label: 'Home', icon: <House size={ICON} /> },
  { id: 'history', label: 'History', icon: <History size={ICON} /> },
  { id: 'bookmarks', label: 'Bookmarks', icon: <Bookmark size={ICON} /> },
  { id: 'visual-history', label: 'Visual History Map', icon: <Share2 size={ICON} /> },
  { id: 'tab-map', label: 'Tab Relationships', icon: <GitBranch size={ICON} /> },
  { id: 'insights', label: 'Browsing Insights', icon: <BarChart3 size={ICON} /> },
  { id: 'settings', label: 'Settings', icon: <Settings size={ICON} /> },
];

/** Destinations with no engine support yet. Shown, disabled, labelled. */
const PLANNED: { label: string; icon: ReactNode }[] = [
  { label: 'Session Time Machine', icon: <Clock size={ICON} /> },
  { label: 'Split View', icon: <SquareSplitHorizontal size={ICON} /> },
  { label: 'Focus Mode', icon: <Timer size={ICON} /> },
  { label: 'Research Assistant', icon: <Sparkles size={ICON} /> },
];

export function Sidebar({ state, active, collapsed, onNavigate, onToggleCollapse }: Props) {
  return (
    <nav
      aria-label="ORBIS navigation"
      className={[
        'flex shrink-0 flex-col border-r border-line-soft bg-surface',
        collapsed ? 'w-[60px]' : 'w-[232px]',
        'transition-[width] duration-150 ease-out',
      ].join(' ')}
    >
      {/* Room for the macOS window buttons, and a handle to drag the window. */}
      <div className="drag-region h-11 shrink-0" />

      <div
        className={[
          'flex shrink-0 items-center gap-2.5 pb-5 pt-1',
          collapsed ? 'justify-center' : 'px-5',
        ].join(' ')}
      >
        <OrbisLogo size={collapsed ? 26 : 30} />
        {!collapsed && (
          <span className="text-xl font-medium tracking-[0.16em] text-text">ORBIS</span>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <ul className="space-y-1">
          {LIVE.map((item) => {
            const isActive = active === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  title={collapsed ? item.label : undefined}
                  className={[
                    'flex h-10 items-center gap-3 rounded-row text-md transition-colors',
                    collapsed ? 'mx-auto w-10 justify-center' : 'w-full px-3',
                    isActive
                      ? 'bg-accent-gradient font-medium text-text shadow-glow'
                      : 'text-text-dim hover:bg-fill hover:text-text',
                  ].join(' ')}
                >
                  {/* flex, not inline: an inline wrapper collapses to a short line
                      box once the label is hidden, squashing the icons together. */}
                  <span className="flex shrink-0">{item.icon}</span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="my-4 border-t border-line-soft" />

        {!collapsed && (
          <p className="px-3 pb-2 text-micro font-medium uppercase tracking-[0.12em] text-text-faint">
            Coming soon
          </p>
        )}
        <ul className="space-y-1">
          {PLANNED.map((item) => (
            <li key={item.label}>
              <div
                aria-disabled="true"
                title={`${item.label} — not implemented yet`}
                className={[
                  'flex h-9 cursor-not-allowed items-center gap-3 rounded-row text-base text-text-faint/70',
                  collapsed ? 'mx-auto w-10 justify-center' : 'w-full px-3',
                ].join(' ')}
              >
                <span className="flex shrink-0">{item.icon}</span>
                {!collapsed && <span className="truncate">{item.label}</span>}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="shrink-0 space-y-2 p-3">
        <WorkspaceSwitcher
          state={state}
          collapsed={collapsed}
          onSwitched={(next) =>
            onNavigate(
              next.activeTabId && next.tabs[next.activeTabId]?.entries.length ? 'web' : 'start',
            )
          }
        />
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
