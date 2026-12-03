import {
  ArrowLeft,
  ArrowRight,
  Command,
  Lock,
  Plus,
  RotateCw,
  Search,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IconButton } from './ui';

/**
 * The browser toolbar.
 *
 * The address bar is the most carefully built control in the app, because it is
 * the one people use constantly and the one that has to communicate state
 * without being asked: what the page is, whether it is secure, whether it is
 * loading, and whether what you just typed was rejected.
 *
 * Four visual states, all distinct: at rest it shows the current URL with its
 * scheme de-emphasised and the host readable; focused it widens its ring and
 * selects everything; loading it shows a sliver of motion; errored it turns its
 * ring red and prints the reason underneath.
 */

interface Props {
  currentUrl: string;
  canBack: boolean;
  canForward: boolean;
  isLoading: boolean;
  /** The current page failed to load; never show it as secure. */
  loadFailed: boolean;
  error: string | null;
  showingInternalPage: boolean;
  /** Whether the page in the address bar is bookmarked; null when there is no web page to save. */
  bookmarked: boolean | null;
  onToggleBookmark: () => void;
  onOpenCommand: () => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onStop: () => void;
  onNavigate: (url: string) => void;
  onNewTab: () => void;
}

export function Toolbar({
  currentUrl,
  canBack,
  canForward,
  isLoading,
  loadFailed,
  error,
  showingInternalPage,
  bookmarked,
  onToggleBookmark,
  onOpenCommand,
  onBack,
  onForward,
  onReload,
  onStop,
  onNavigate,
  onNewTab,
}: Props) {
  const [draft, setDraft] = useState(currentUrl);
  const [dirty, setDirty] = useState(false);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!dirty) setDraft(currentUrl);
  }, [currentUrl, dirty]);

  // Cmd/Ctrl+L focuses the address bar, as every browser does.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = () => {
    const value = draft.trim();
    if (!value) return;
    onNavigate(value);
    setDirty(false);
    inputRef.current?.blur();
  };

  // A failed https:// load (e.g. an expired certificate) is not a secure page;
  // a padlock there would claim the opposite of what happened.
  const secure = currentUrl.startsWith('https://') && !loadFailed;
  const hasPage = currentUrl.length > 0;

  return (
    <div className="shrink-0 bg-surface px-3 py-2">
      <div className="flex items-center gap-1.5">
        <IconButton
          label="Back"
          disabledHint="No previous page in this tab"
          disabled={!canBack}
          onClick={onBack}
        >
          <ArrowLeft size={16} />
        </IconButton>
        <IconButton
          label="Forward"
          disabledHint="No page ahead in this tab"
          disabled={!canForward}
          onClick={onForward}
        >
          <ArrowRight size={16} />
        </IconButton>
        <IconButton
          label={isLoading ? 'Stop loading' : 'Reload'}
          disabledHint="This tab has no page to reload"
          disabled={!hasPage}
          onClick={isLoading ? onStop : onReload}
        >
          {isLoading ? <X size={16} /> : <RotateCw size={15} />}
        </IconButton>

        <div className="relative mx-1 min-w-0 flex-1">
          <div
            className={[
              'relative flex h-8 items-center gap-2 overflow-hidden rounded-[var(--radius-control)] px-2.5',
              'bg-raised ring-1',
              error
                ? 'ring-danger/60'
                : focused
                  ? 'ring-accent/60'
                  : 'ring-line hover:ring-line-strong',
            ].join(' ')}
          >
            {/* Site information. Absent rather than guessed when there is no page. */}
            <span className="shrink-0 text-text-faint" aria-hidden>
              {!hasPage ? (
                <Search size={13} />
              ) : secure ? (
                <Lock size={12} className="text-ok/70" />
              ) : (
                <ShieldAlert size={13} className="text-warn/80" />
              )}
            </span>

            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setDirty(true);
              }}
              onFocus={(e) => {
                setFocused(true);
                e.target.select();
              }}
              onBlur={() => setFocused(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submit();
                if (e.key === 'Escape') {
                  setDraft(currentUrl);
                  setDirty(false);
                  inputRef.current?.blur();
                }
              }}
              placeholder="Search Google or enter a web address"
              spellCheck={false}
              autoComplete="off"
              aria-label="Address bar"
              aria-invalid={!!error}
              className="min-w-0 flex-1 bg-transparent text-small text-text outline-none placeholder:text-text-faint/80"
            />

            {isLoading && (
              <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden">
                <span className="orbis-loading-sliver block h-full w-1/4 bg-accent" />
              </span>
            )}
          </div>
        </div>

        <IconButton
          label={bookmarked ? 'Remove bookmark' : 'Bookmark this page'}
          disabledHint="Open a web page to bookmark it"
          disabled={bookmarked === null}
          active={!!bookmarked}
          onClick={onToggleBookmark}
        >
          <Star
            size={15}
            className={bookmarked ? 'fill-accent text-accent' : undefined}
          />
        </IconButton>
        <button
          type="button"
          onClick={onOpenCommand}
          title="Command Center: search tabs, bookmarks, history and actions"
          className="hidden h-8 shrink-0 items-center gap-2 rounded-full bg-raised px-3 text-tiny text-text-dim ring-1 ring-line hover:text-text hover:ring-line-strong md:flex"
        >
          <Command size={13} />
          Command
          <kbd className="text-micro text-text-faint">⌘K</kbd>
        </button>
        <IconButton label="New tab" onClick={onNewTab}>
          <Plus size={16} />
        </IconButton>
      </div>

      {/* Refusals are inline and transient. A modal would block the window and
          an alert box is interruption, not error handling. */}
      {error && (
        <p role="alert" className="mt-1.5 pl-[108px] text-tiny text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
