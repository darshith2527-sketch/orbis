import type { ReactNode } from 'react';

/**
 * ORBIS UI primitives.
 *
 * Every control in the app is built from these, so hover, focus, disabled and
 * tooltip behaviour is defined once rather than re-invented per component. If a
 * new feature needs a button, it uses one of these variants; if none fits, the
 * right move is to add a variant here, not to style a button inline.
 */

type Variant = 'ghost' | 'subtle' | 'accent' | 'danger';
type Size = 'sm' | 'md';

const VARIANTS: Record<Variant, string> = {
  // Default chrome control: invisible until pointed at.
  ghost: 'text-text-dim hover:bg-raised hover:text-text',
  // A control that should read as present even at rest.
  subtle: 'bg-raised text-text hover:bg-overlay ring-1 ring-line',
  // Reserved for the single primary action in a view.
  accent: 'bg-accent/15 text-text ring-1 ring-accent/40 hover:bg-accent/25',
  danger: 'text-danger hover:bg-danger/10',
};

const SIZES: Record<Size, string> = {
  sm: 'h-7 px-2 text-tiny gap-1.5',
  md: 'h-8 px-3 text-small gap-2',
};

export function Button({
  children,
  variant = 'subtle',
  size = 'md',
  disabled,
  title,
  onClick,
  className = '',
  type = 'button',
}: {
  children: ReactNode;
  variant?: Variant;
  size?: Size;
  disabled?: boolean;
  title?: string;
  onClick?: () => void;
  className?: string;
  type?: 'button' | 'submit';
}) {
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={[
        'inline-flex items-center justify-center rounded-[var(--radius-control)] font-medium whitespace-nowrap',
        disabled ? 'cursor-not-allowed opacity-40' : VARIANTS[variant],
        SIZES[size],
        className,
      ].join(' ')}
    >
      {children}
    </button>
  );
}

/**
 * A square icon control.
 *
 * `label` is required and becomes both the accessible name and the default
 * tooltip — an icon button with no name is unusable with a screen reader and
 * ambiguous with a mouse. When disabled, `disabledHint` explains *why* rather
 * than leaving a dead control with no explanation.
 */
export function IconButton({
  children,
  label,
  disabledHint,
  variant = 'ghost',
  size = 'md',
  disabled,
  active,
  onClick,
  className = '',
}: {
  children: ReactNode;
  label: string;
  disabledHint?: string;
  variant?: Variant;
  size?: Size;
  disabled?: boolean;
  active?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={disabled ? (disabledHint ?? label) : label}
      disabled={disabled}
      onClick={onClick}
      className={[
        'inline-grid place-items-center rounded-[var(--radius-control)]',
        size === 'sm' ? 'h-7 w-7' : 'h-8 w-8',
        disabled
          ? 'cursor-not-allowed text-text-faint/50'
          : active
            ? 'bg-accent/15 text-accent-soft ring-1 ring-accent/30'
            : VARIANTS[variant],
        className,
      ].join(' ')}
    >
      {children}
    </button>
  );
}

/** A labelled container for internal pages. */
export function Panel({
  title,
  hint,
  actions,
  children,
  className = '',
}: {
  title?: string;
  hint?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={[
        'rounded-[var(--radius-panel)] bg-surface ring-1 ring-line-soft',
        className,
      ].join(' ')}
    >
      {(title || actions) && (
        <header className="flex items-center gap-3 border-b border-line-soft px-4 py-2.5">
          {title && (
            <h2 className="text-tiny font-semibold uppercase tracking-[0.09em] text-text-dim">
              {title}
            </h2>
          )}
          {hint && <span className="text-tiny text-text-faint">{hint}</span>}
          {actions && <div className="ml-auto flex items-center gap-1.5">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

/**
 * The empty state.
 *
 * Every list in ORBIS uses this rather than rendering nothing, because a blank
 * region reads as a bug. The copy says what would appear here and how to make
 * it appear.
 */
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid place-items-center px-6 py-10 text-center">
      <div className="max-w-xs">
        {icon && <div className="mb-3 grid place-items-center text-text-faint">{icon}</div>}
        <p className="text-small text-text">{title}</p>
        {body && <p className="mt-1 text-tiny leading-relaxed text-text-faint">{body}</p>}
        {action && <div className="mt-4 flex justify-center">{action}</div>}
      </div>
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'accent' | 'ok' | 'warn' | 'danger';
}) {
  const tones = {
    neutral: 'text-text-faint ring-line',
    accent: 'text-accent-soft ring-accent/30',
    ok: 'text-ok ring-ok/30',
    warn: 'text-warn ring-warn/30',
    danger: 'text-danger ring-danger/30',
  } as const;
  return (
    <span
      className={[
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-micro font-medium ring-1',
        tones[tone],
      ].join(' ')}
    >
      {children}
    </span>
  );
}

/**
 * The marker for a destination that has no engine support yet.
 *
 * Used instead of a working-looking control. Nothing in ORBIS pretends to do
 * something it cannot do — a planned feature says so, plainly, and says what it
 * is waiting on.
 */
export function PlannedNotice({ feature, needs }: { feature: string; needs: string }) {
  return (
    <div className="rounded-[var(--radius-panel)] bg-surface px-4 py-3 ring-1 ring-line-soft">
      <div className="flex items-center gap-2">
        <Badge tone="warn">Planned</Badge>
        <span className="text-small text-text">{feature}</span>
      </div>
      <p className="mt-1.5 text-tiny leading-relaxed text-text-faint">
        Not implemented yet. {needs}
      </p>
    </div>
  );
}

/** A row of key/value statistics, used by Insights and the inspector. */
export function Stat({
  label,
  value,
  sub,
}: {
  label: string;
  value: ReactNode;
  sub?: string;
}) {
  return (
    <div className="rounded-[var(--radius-panel)] bg-surface px-4 py-3 ring-1 ring-line-soft">
      <p className="text-tiny text-text-faint">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-text">{value}</p>
      {sub && <p className="mt-0.5 text-micro text-text-faint">{sub}</p>}
    </div>
  );
}

/** A horizontal proportion bar. Width is always a real share of a real total. */
export function Meter({ value, total, tone = 'accent' }: { value: number; total: number; tone?: 'accent' | 'dim' }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-line-soft"
      role="img"
      aria-label={`${pct}% of ${total}`}
    >
      <div
        className={['h-full rounded-full', tone === 'accent' ? 'bg-accent' : 'bg-line-strong'].join(' ')}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
