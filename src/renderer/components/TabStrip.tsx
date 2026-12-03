import { Plus, X } from 'lucide-react';
import type { BrowserState } from '../../shared/types';

interface Props {
  state: BrowserState;
  onSwitch: (tabId: string) => void;
  onClose: (tabId: string) => void;
  onNew: () => void;
}

export function TabStrip({ state, onSwitch, onClose, onNew }: Props) {
  const onlyOne = state.tabOrder.length === 1;

  return (
    <div className="flex h-9 shrink-0 items-stretch gap-1 border-b border-line bg-surface px-2">
      {state.tabOrder.map((id) => {
        const tab = state.tabs[id];
        if (!tab) return null;
        const active = state.activeTabId === id;
        return (
          <div
            key={id}
            className={[
              'group flex min-w-0 max-w-[220px] flex-1 items-center gap-2 rounded-t-lg px-3 text-[12px]',
              active ? 'bg-surface-2 text-text' : 'text-muted hover:bg-surface-2/60',
            ].join(' ')}
          >
            <button
              type="button"
              className="min-w-0 flex-1 truncate text-left"
              onClick={() => onSwitch(id)}
              title={tab.title}
            >
              {tab.title}
            </button>
            {/* Hidden on the last tab rather than rendered and refused: the UI
                should not offer an action it will reject. The handler guards it
                anyway, so a bug in one layer cannot corrupt state. */}
            {!onlyOne && (
              <button
                type="button"
                aria-label={`Close ${tab.title}`}
                className="rounded p-0.5 opacity-0 transition group-hover:opacity-100 hover:bg-line focus-visible:opacity-100"
                onClick={() => onClose(id)}
              >
                <X size={12} />
              </button>
            )}
          </div>
        );
      })}

      <button
        type="button"
        aria-label="New tab"
        className="my-1 ml-1 grid w-8 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text"
        onClick={onNew}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}
