import {
  BarChart3,
  Bookmark,
  ChevronLeft,
  Clock,
  GitBranch,
  History,
  House,
  Layers,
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
  { label: 'Workspaces', icon: <Layers size={ICON} /> },
  { label: 'Session Time Machine', icon: <Clock size={ICON} /> },
  { label: 'Split View', icon: <SquareSplitHorizontal size={ICON} /> },
  { label: 'Focus Mode', icon: <Timer size={ICON} /> },
  { label: 'Research Assistant', icon: <Sparkles size={ICON} /> },
];

export function Sidebar({ state, active, collapsed, onNavigate, onToggleCollapse }: Props) {
  const tabs = state.tabOrder.length;

  return (
    <nav
      aria-label="ORBIS navigation"
      className={[
        'flex shrink-0 flex-col border-r border-white/[0.06] bg-[#0d0c14]',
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
          <span className="text-[19px] font-medium tracking-[0.16em] text-white">ORBIS</span>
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
                    'flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[13.5px] transition-colors',
                    collapsed ? 'justify-center px-0' : '',
                    isActive
                      ? 'bg-[linear-gradient(90deg,#7c3aed,rgb(109_40_217/0.8))] font-medium text-white shadow-[0_4px_18px_-6px] shadow-[#7c3aed]/70'
                      : 'text-white/75 hover:bg-white/[0.05] hover:text-white',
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

        <div className="my-4 border-t border-white/[0.06]" />

        {!collapsed && (
          <p className="px-3 pb-2 text-micro font-medium uppercase tracking-[0.12em] text-white/35">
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
                  'flex h-9 w-full cursor-not-allowed items-center gap-3 rounded-xl px-3 text-[13px] text-white/30',
                  collapsed ? 'justify-center px-0' : '',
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
        {collapsed ? (
          <div
            className="mx-auto grid h-9 w-9 place-items-center rounded-xl bg-white/[0.04] ring-1 ring-white/[0.07]"
            title={`Personal workspace · ${tabs} ${tabs === 1 ? 'tab' : 'tabs'}`}
          >
            <span className="h-2 w-2 rounded-full bg-accent" />
          </div>
        ) : (
          <div
            className="relative overflow-hidden rounded-2xl bg-white/[0.04] px-4 pb-6 pt-3.5 ring-1 ring-white/[0.07]"
            title="One workspace today; switching between workspaces is coming soon"
          >
            <div className="flex items-center gap-2 text-[13px] font-medium text-white">
              <span className="h-2 w-2 rounded-full bg-accent shadow-[0_0_8px] shadow-accent/80" />
              Personal Workspace
            </div>
            <div className="mt-1 pl-4 text-tiny text-white/50">
              {tabs} {tabs === 1 ? 'tab' : 'tabs'} · Active
            </div>
            <svg
              className="absolute inset-x-0 bottom-0 h-7 w-full"
              viewBox="0 0 200 28"
              preserveAspectRatio="none"
              aria-hidden
            >
              <path d="M0 22 C40 8 70 26 110 14 C145 4 170 18 200 10 L200 28 L0 28Z" fill="#7c3aed" opacity="0.35" />
              <path d="M0 26 C50 16 90 28 130 20 C160 14 185 22 200 18 L200 28 L0 28Z" fill="#a78bfa" opacity="0.25" />
            </svg>
          </div>
        )}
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
