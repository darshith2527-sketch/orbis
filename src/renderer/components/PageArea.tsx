import { useEffect, useRef } from 'react';
import { Compass } from 'lucide-react';

/**
 * The hole the Chromium view sits in.
 *
 * The webpage is a separate WebContentsView composited over the window, not a
 * DOM node, so this component's only job is to measure its own rectangle and
 * tell the main process where to put the page. The empty state renders behind
 * that rectangle and is simply uncovered when the tab has no page.
 */
export function PageArea({ hasPage }: { hasPage: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const report = () => {
      const r = el.getBoundingClientRect();
      void window.orbis.setViewBounds({
        x: r.left,
        y: r.top,
        width: r.width,
        height: r.height,
      });
    };

    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    window.addEventListener('resize', report);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', report);
    };
  }, []);

  return (
    <div ref={ref} className="relative min-w-0 flex-1 bg-ink">
      {!hasPage && (
        <div className="grid h-full place-items-center">
          <div className="max-w-sm text-center">
            <Compass size={28} className="mx-auto mb-3 text-muted/60" />
            <p className="text-[13px] text-text">This tab is empty</p>
            <p className="mt-1 text-[12px] text-muted">
              Type a web address above to start browsing. This tab keeps its own history,
              separate from every other tab.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
