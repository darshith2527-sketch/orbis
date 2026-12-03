import { Globe, Plus, X } from 'lucide-react';
import type { BrowserState } from '../../shared/types';
import { workspaceTabs } from '../lib/derive';
import { IconButton } from './ui';

/**
 * The tab strip.
 *
 * ORBIS tabs are flat-topped panels that merge into the toolbar below them,
 * rather than the rounded trapezoids every other browser uses — the active tab
 * reads as the same surface as the chrome it belongs to, with an accent hairline
 * marking it. The strip scrolls horizontally rather than shrinking tabs to
 * illegibility.
 */

interface Props {
  state: BrowserState;
  onSwitch: (tabId: string) => void;
  onClose: (tabId: string) => void;
  /** The tab was right-clicked: show its menu. */
  onMenu: (tabId: string) => void;
  onNew: () => void;
  /** The sidebar is collapsed, so the strip starts under the macOS window buttons. */
  clearTrafficLights?: boolean;
}

export function TabStrip({
  state,
  onSwitch,
  onClose,
  onMenu,
  onNew,
  clearTrafficLights = false,
}: Props) {
  const shown = workspaceTabs(state);
  const onlyOne = shown.length === 1;

  return (
    <div
      role="tablist"
      aria-label="Open tabs"
      className={[
        'drag-region flex h-9 shrink-0 items-end gap-px overflow-x-auto bg-bg px-2 pt-1.5',
        // The collapsed sidebar is 60px; the traffic lights need ~85px.
        clearTrafficLights ? 'pl-[30px]' : '',
      ].join(' ')}
    >
      {shown.map((id) => {
        const tab = state.tabs[id];
        if (!tab) return null;
        const active = state.activeTabId === id;
        const current = tab.currentIndex >= 0 ? tab.entries[tab.currentIndex] : null;

        return (
          <div
            key={id}
            role="tab"
            aria-selected={active}
            onContextMenu={(e) => {
              e.preventDefault();
              onMenu(id);
            }}
            className={[
              'no-drag group relative flex h-[30px] min-w-[120px] max-w-[200px] shrink-0 items-center gap-2 px-2.5',
              'rounded-t-[8px] text-tiny',
              active
                ? 'bg-surface text-text'
                : 'bg-transparent text-text-dim hover:bg-surface/60 hover:text-text',
            ].join(' ')}
          >
            {/* The accent hairline is the only thing marking the active tab.
                It is enough, and it keeps the strip quiet. */}
            {active && (
              <span
                className="absolute inset-x-0 top-0 h-[2px] rounded-full bg-accent"
                aria-hidden
              />
            )}

            <span className="shrink-0 text-text-faint" aria-hidden>
              {tab.isLoading ? (
                <span className="block h-3 w-3 animate-spin rounded-full border border-line-strong border-t-accent" />
              ) : (
                <Globe size={12} />
              )}
            </span>

            <button
              type="button"
              className="min-w-0 flex-1 truncate text-left"
              onClick={() => onSwitch(id)}
              title={current ? current.url : `${tab.title} — no page yet`}
            >
              {tab.title}
            </button>

            {/* Hidden rather than rendered-and-refused on the last tab: the UI
                does not offer an action it will reject. The handler guards it
                anyway, so a bug in one layer cannot corrupt state. */}
            {!onlyOne && (
              <button
                type="button"
                aria-label={`Close ${tab.title}`}
                onClick={() => onClose(id)}
                className={[
                  'grid h-4 w-4 shrink-0 place-items-center rounded-[4px] text-text-faint',
                  'opacity-0 hover:bg-line hover:text-text group-hover:opacity-100 focus-visible:opacity-100',
                ].join(' ')}
              >
                <X size={11} />
              </button>
            )}
          </div>
        );
      })}

      <IconButton
        label="New tab"
        size="sm"
        onClick={onNew}
        className="no-drag mb-0.5 ml-1 shrink-0"
      >
        <Plus size={14} />
      </IconButton>
    </div>
  );
}
