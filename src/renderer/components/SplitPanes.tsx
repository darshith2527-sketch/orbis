import { ArrowLeftRight, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { BrowserState } from '../../shared/types';
import { IconButton } from './ui';

/**
 * Split View: two tabs side by side.
 *
 * Each page is a native Chromium view, so this component draws only what is
 * around them — a slim header over each pane and the divider between — and
 * reports where each page goes. Each tab keeps its own history: Back, Forward
 * and the address bar act on the pane in use, marked by the accent line.
 */

export interface SplitState {
  left: string;
  right: string;
  /** Width of the left pane, as a share of the whole: 0.2 to 0.8. */
  ratio: number;
}

export const MIN_RATIO = 0.2;
export const MAX_RATIO = 0.8;

export function SplitPanes({
  state,
  split,
  onRatio,
  onFocusPane,
  onSwap,
  onClosePane,
}: {
  state: BrowserState;
  split: SplitState;
  onRatio: (ratio: number) => void;
  onFocusPane: (tabId: string) => void;
  onSwap: () => void;
  /** Close one pane: Split View ends and the other tab stays on screen. */
  onClosePane: (tabId: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const leftBody = useRef<HTMLDivElement>(null);
  const rightBody = useRef<HTMLDivElement>(null);

  // Report both panes' rectangles whenever either moves or resizes.
  useEffect(() => {
    const l = leftBody.current;
    const r = rightBody.current;
    if (!l || !r) return;
    const rect = (el: HTMLElement) => {
      const b = el.getBoundingClientRect();
      return { x: b.left, y: b.top, width: b.width, height: b.height };
    };
    const report = () =>
      void window.orbis.setSplitView({
        left: { tabId: split.left, rect: rect(l) },
        right: { tabId: split.right, rect: rect(r) },
      });
    report();
    const observer = new ResizeObserver(report);
    observer.observe(l);
    observer.observe(r);
    window.addEventListener('resize', report);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', report);
    };
  }, [split.left, split.right, split.ratio]);

  // Leaving Split View (this component unmounting) shows one page again.
  useEffect(() => () => void window.orbis.setSplitView(null), []);

  const startDrag = (e: React.PointerEvent) => {
    const el = root.current;
    if (!el) return;
    e.preventDefault();
    const box = el.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const ratio = (ev.clientX - box.left) / box.width;
      onRatio(Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio)));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const pane = (tabId: string, body: React.RefObject<HTMLDivElement | null>, share: number) => {
    const tab = state.tabs[tabId];
    const focused = state.activeTabId === tabId;
    const entry = tab && tab.currentIndex >= 0 ? tab.entries[tab.currentIndex] : null;
    return (
      <section
        aria-label={`Split pane: ${tab?.title ?? 'tab'}`}
        className="flex min-w-0 flex-col"
        style={{ flexBasis: 0, flexGrow: share }}
      >
        <header
          onClick={() => !focused && onFocusPane(tabId)}
          className={[
            'relative flex h-7 shrink-0 items-center gap-2 bg-surface px-2.5 text-tiny',
            focused ? 'text-text' : 'cursor-pointer text-text-faint hover:text-text-dim',
          ].join(' ')}
        >
          {focused && (
            <span className="absolute inset-x-0 bottom-0 h-[2px] bg-accent" aria-hidden />
          )}
          <span className="min-w-0 flex-1 truncate" title={entry?.url}>
            {tab?.title ?? 'Closed tab'}
          </span>
          {/* Stop the click reaching the header, which would focus this pane. */}
          <span className="flex items-center" onClick={(e) => e.stopPropagation()}>
            {tabId === split.left && (
              <IconButton label="Swap sides" size="sm" onClick={onSwap} className="!h-6 !w-6">
                <ArrowLeftRight size={12} />
              </IconButton>
            )}
            <IconButton
              label="Close this pane"
              size="sm"
              onClick={() => onClosePane(tabId)}
              className="!h-6 !w-6"
            >
              <X size={12} />
            </IconButton>
          </span>
        </header>
        {/* The page is drawn here, by Chromium, over this placeholder. */}
        <div ref={body} className="min-h-0 flex-1 bg-sunken" />
      </section>
    );
  };

  return (
    <div ref={root} className="absolute inset-0 flex bg-bg">
      {pane(split.left, leftBody, split.ratio)}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize split panes"
        aria-valuenow={Math.round(split.ratio * 100)}
        aria-valuemin={MIN_RATIO * 100}
        aria-valuemax={MAX_RATIO * 100}
        tabIndex={0}
        onPointerDown={startDrag}
        onDoubleClick={() => onRatio(0.5)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') onRatio(Math.max(MIN_RATIO, split.ratio - 0.05));
          if (e.key === 'ArrowRight') onRatio(Math.min(MAX_RATIO, split.ratio + 0.05));
        }}
        title="Drag to resize, double-click to make the panes equal"
        className="group flex w-2 shrink-0 cursor-col-resize flex-col items-center bg-surface"
      >
        <div className="h-7 w-full bg-surface" />
        <div className="my-1 w-[2px] flex-1 rounded-full bg-line group-hover:bg-accent/60" />
      </div>
      {pane(split.right, rightBody, 1 - split.ratio)}
    </div>
  );
}
