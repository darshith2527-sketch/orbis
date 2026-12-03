import { Globe, Plus, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import type { BrowserState, TabGroup, WorkspaceColor } from '../../shared/types';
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
 *
 * A tab group shows as a coloured label before its tabs, and its tabs carry a
 * line in the group's colour along their foot. Clicking the label folds the
 * group away (its active tab stays visible); right-clicking it opens the group
 * menu; double-clicking renames it in place.
 */

/** Full class names, so Tailwind can see them. */
const GROUP_TONE: Record<WorkspaceColor, { label: string; line: string }> = {
  violet: { label: 'bg-ws-violet/20 text-ws-violet ring-ws-violet/40', line: 'bg-ws-violet' },
  blue: { label: 'bg-ws-blue/20 text-ws-blue ring-ws-blue/40', line: 'bg-ws-blue' },
  green: { label: 'bg-ws-green/20 text-ws-green ring-ws-green/40', line: 'bg-ws-green' },
  amber: { label: 'bg-ws-amber/20 text-ws-amber ring-ws-amber/40', line: 'bg-ws-amber' },
  rose: { label: 'bg-ws-rose/20 text-ws-rose ring-ws-rose/40', line: 'bg-ws-rose' },
};

interface Props {
  state: BrowserState;
  onSwitch: (tabId: string) => void;
  onClose: (tabId: string) => void;
  /** The tab was right-clicked: show its menu. */
  onMenu: (tabId: string) => void;
  onNew: () => void;
  /** A group label was right-clicked: show the group menu. Resolves true to start renaming. */
  onGroupMenu: (groupId: string) => Promise<boolean>;
  onToggleGroup: (groupId: string) => void;
  onRenameGroup: (groupId: string, name: string) => void;
  /** Tabs shown side by side in Split View, marked in the strip. */
  splitTabIds?: readonly string[];
  /** The sidebar is collapsed, so the strip starts under the macOS window buttons. */
  clearTrafficLights?: boolean;
}

export function TabStrip({
  state,
  onSwitch,
  onClose,
  onMenu,
  onNew,
  onGroupMenu,
  onToggleGroup,
  onRenameGroup,
  splitTabIds = [],
  clearTrafficLights = false,
}: Props) {
  const shown = workspaceTabs(state);
  const onlyOne = shown.length === 1;
  const [renaming, setRenaming] = useState<string | null>(null);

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
      {shown.map((id, i) => {
        const tab = state.tabs[id];
        if (!tab) return null;
        const active = state.activeTabId === id;
        const current = tab.currentIndex >= 0 ? tab.entries[tab.currentIndex] : null;
        const group = tab.groupId ? state.groups[tab.groupId] : undefined;
        const startsGroup = !!group && state.tabs[shown[i - 1]]?.groupId !== group.id;
        // A folded group hides its tabs, except the one on screen.
        const hidden = !!group?.collapsed && !active;

        return (
          <Fragment key={id}>
            {startsGroup && group && (
              <GroupLabel
                group={group}
                count={shown.filter((t) => state.tabs[t]?.groupId === group.id).length}
                renaming={renaming === group.id}
                onToggle={() => onToggleGroup(group.id)}
                onMenu={() =>
                  void onGroupMenu(group.id).then((rename) => rename && setRenaming(group.id))
                }
                onStartRename={() => setRenaming(group.id)}
                onRename={(name) => {
                  setRenaming(null);
                  if (name !== null && name !== group.name) onRenameGroup(group.id, name);
                }}
              />
            )}
            {!hidden && (
              <div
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
                {group && (
                  <span
                    className={`absolute inset-x-1.5 bottom-0 h-[2px] rounded-full ${GROUP_TONE[group.color].line}`}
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

                {splitTabIds.includes(id) && (
                  <span
                    className="shrink-0 rounded-[4px] bg-fill-strong px-1 text-micro text-text-faint"
                    title="Shown in Split View"
                  >
                    Split
                  </span>
                )}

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
            )}
          </Fragment>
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

function GroupLabel({
  group,
  count,
  renaming,
  onToggle,
  onMenu,
  onStartRename,
  onRename,
}: {
  group: TabGroup;
  count: number;
  renaming: boolean;
  onToggle: () => void;
  onMenu: () => void;
  onStartRename: () => void;
  /** The new name, or null when renaming was cancelled. */
  onRename: (name: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (renaming) input.current?.select();
  }, [renaming]);
  const tone = GROUP_TONE[group.color];

  if (renaming) {
    return (
      <input
        ref={input}
        defaultValue={group.name}
        maxLength={40}
        aria-label="Group name"
        placeholder="Name this group"
        onBlur={(e) => onRename(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onRename(e.currentTarget.value);
          if (e.key === 'Escape') onRename(null);
        }}
        className={`no-drag mb-1 h-6 w-32 shrink-0 rounded-control px-2 text-tiny font-medium outline-none ring-1 ${tone.label}`}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      onDoubleClick={onStartRename}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu();
      }}
      title={`${group.name || 'Unnamed group'} · ${count} ${count === 1 ? 'tab' : 'tabs'} — click to ${
        group.collapsed ? 'expand' : 'collapse'
      }, double-click to rename, right-click for more`}
      aria-expanded={!group.collapsed}
      className={[
        'no-drag mb-1 ml-1 mr-0.5 flex h-6 max-w-[140px] shrink-0 items-center gap-1.5 rounded-control px-2',
        'text-tiny font-medium ring-1',
        tone.label,
      ].join(' ')}
    >
      {group.name ? (
        <span className="truncate">{group.name}</span>
      ) : (
        <span className={`h-2 w-2 rounded-full ${tone.line}`} aria-hidden />
      )}
      {group.collapsed && <span className="tabular-nums opacity-80">{count}</span>}
    </button>
  );
}
