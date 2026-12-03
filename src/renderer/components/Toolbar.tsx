import { ArrowLeft, ArrowRight, RotateCw, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface Props {
  currentUrl: string;
  canBack: boolean;
  canForward: boolean;
  isLoading: boolean;
  error: string | null;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onStop: () => void;
  onNavigate: (url: string) => void;
}

export function Toolbar({
  currentUrl,
  canBack,
  canForward,
  isLoading,
  error,
  onBack,
  onForward,
  onReload,
  onStop,
  onNavigate,
}: Props) {
  const [draft, setDraft] = useState(currentUrl);
  const [dirty, setDirty] = useState(false);

  // Follow the engine's current URL unless the user is mid-edit.
  useEffect(() => {
    if (!dirty) setDraft(currentUrl);
  }, [currentUrl, dirty]);

  const submit = () => {
    const value = draft.trim();
    if (!value) return;
    onNavigate(value);
    setDirty(false);
  };

  return (
    <div className="shrink-0 border-b border-line bg-surface px-3 py-2">
      <div className="flex items-center gap-2">
        <NavButton label="Back" disabled={!canBack} onClick={onBack} title="No previous page in this tab">
          <ArrowLeft size={15} />
        </NavButton>
        <NavButton label="Forward" disabled={!canForward} onClick={onForward} title="No page ahead in this tab">
          <ArrowRight size={15} />
        </NavButton>
        <NavButton label={isLoading ? 'Stop' : 'Reload'} onClick={isLoading ? onStop : onReload}>
          {isLoading ? <X size={15} /> : <RotateCw size={14} />}
        </NavButton>

        <div className="relative flex-1">
          <input
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setDirty(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit();
              if (e.key === 'Escape') {
                setDraft(currentUrl);
                setDirty(false);
              }
            }}
            placeholder="Enter a web address"
            spellCheck={false}
            aria-invalid={!!error}
            className={[
              'h-8 w-full rounded-lg bg-surface-2 px-3 text-[12.5px] text-text outline-none',
              'placeholder:text-muted/70 focus:ring-1 focus:ring-accent',
              error ? 'ring-1 ring-bad' : '',
            ].join(' ')}
          />
        </div>

        <button
          type="button"
          onClick={submit}
          className="h-8 rounded-lg bg-accent/15 px-3 text-[12px] font-medium text-text ring-1 ring-accent/40 hover:bg-accent/25"
        >
          Visit
        </button>
      </div>

      {/* Refusals are inline, never modal: an alert box would block the demo. */}
      {error && <p className="mt-1.5 pl-1 text-[11.5px] text-bad">{error}</p>}
    </div>
  );
}

function NavButton({
  children,
  label,
  disabled,
  title,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={disabled ? title : label}
      disabled={disabled}
      onClick={onClick}
      className={[
        'grid h-8 w-8 place-items-center rounded-lg',
        disabled
          ? 'cursor-not-allowed text-muted/35'
          : 'text-text hover:bg-surface-2 focus-visible:ring-1 focus-visible:ring-accent',
      ].join(' ')}
    >
      {children}
    </button>
  );
}
