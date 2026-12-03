import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { BrowserState, Workspace, WorkspaceColor } from '../../shared/types';
import { WORKSPACE_COLORS } from '../../shared/types';
import { Button, Confirm, IconButton } from './ui';

/**
 * The workspace list at the foot of the sidebar: one row per workspace with
 * its colour, name and tab count. Click to switch; hover for rename and delete;
 * "+" to create one. Collapsed, each workspace is a coloured dot.
 *
 * Commands go straight to the main process. The UI never offers what the
 * engine would refuse: the last workspace has no delete button.
 */

/** Full class names, so Tailwind can see them. */
export const WS_DOT: Record<WorkspaceColor, string> = {
  violet: 'bg-ws-violet',
  blue: 'bg-ws-blue',
  green: 'bg-ws-green',
  amber: 'bg-ws-amber',
  rose: 'bg-ws-rose',
};

const MAX_NAME = 40;

export function WorkspaceSwitcher({
  state,
  collapsed,
  onSwitched,
}: {
  state: BrowserState;
  collapsed: boolean;
  /** Called with the new state when the active workspace changed, so the app shows its tab. */
  onSwitched: (next: BrowserState) => void;
}) {
  const [creating, setCreating] = useState(false);
  const counts: Record<string, number> = {};
  for (const t of Object.values(state.tabs))
    counts[t.workspaceId] = (counts[t.workspaceId] ?? 0) + 1;
  const workspaces = state.workspaceOrder.map((id) => state.workspaces[id]).filter(Boolean);
  const onlyOne = workspaces.length === 1;
  const active = (id: string) => id === state.activeWorkspaceId;

  const switchTo = (id: string) => {
    if (id === state.activeWorkspaceId) return;
    void window.orbis.switchWorkspace(id).then((r) => r.ok && onSwitched(r.payload.state));
  };

  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-2 py-1">
        {workspaces.map((ws) => (
          <button
            key={ws.id}
            type="button"
            onClick={() => switchTo(ws.id)}
            title={`${ws.name} · ${counts[ws.id] ?? 0} tabs`}
            aria-label={`Switch to ${ws.name}`}
            aria-current={ws.id === state.activeWorkspaceId ? 'true' : undefined}
            className={[
              'grid h-8 w-8 place-items-center rounded-row',
              ws.id === state.activeWorkspaceId
                ? 'bg-fill-strong ring-1 ring-line-strong'
                : 'hover:bg-fill',
            ].join(' ')}
          >
            <span className={`h-2.5 w-2.5 rounded-full ${WS_DOT[ws.color]}`} />
          </button>
        ))}
      </div>
    );
  }

  return (
    <section aria-label="Workspaces" className="rounded-panel bg-fill p-2 ring-1 ring-line-soft">
      <header className="flex items-center justify-between pb-1 pl-2">
        <h2 className="text-micro font-medium uppercase tracking-[0.12em] text-text-faint">
          Workspaces
        </h2>
        <IconButton label="New workspace" size="sm" onClick={() => setCreating((c) => !c)}>
          <Plus size={14} />
        </IconButton>
      </header>

      <ul className="space-y-0.5">
        {workspaces.map((ws) => (
          <WorkspaceRow
            key={ws.id}
            ws={ws}
            tabs={counts[ws.id] ?? 0}
            active={ws.id === state.activeWorkspaceId}
            canDelete={!onlyOne}
            onSwitch={() => switchTo(ws.id)}
            onDeleted={(next) => active(ws.id) && onSwitched(next)}
          />
        ))}
      </ul>

      {creating && (
        <NameForm
          initial=""
          placeholder="Workspace name"
          submitLabel="Create"
          onCancel={() => setCreating(false)}
          onSubmit={(name) =>
            void window.orbis.createWorkspace(name).then((r) => {
              if (!r.ok) return;
              setCreating(false);
              onSwitched(r.payload.state);
            })
          }
        />
      )}
    </section>
  );
}

function WorkspaceRow({
  ws,
  tabs,
  active,
  canDelete,
  onSwitch,
  onDeleted,
}: {
  ws: Workspace;
  tabs: number;
  active: boolean;
  canDelete: boolean;
  onSwitch: () => void;
  onDeleted: (next: BrowserState) => void;
}) {
  const [mode, setMode] = useState<'view' | 'rename' | 'delete'>('view');

  if (mode === 'rename') {
    return (
      <li>
        <NameForm
          initial={ws.name}
          placeholder="Workspace name"
          submitLabel="Save"
          color={ws.color}
          onCancel={() => setMode('view')}
          onSubmit={(name, color) =>
            void window.orbis
              .renameWorkspace(ws.id, name, color)
              .then((r) => r.ok && setMode('view'))
          }
        />
      </li>
    );
  }

  if (mode === 'delete') {
    return (
      <li className="rounded-row bg-fill-strong p-2">
        <Confirm
          question={`Delete “${ws.name}” and close its ${tabs} ${tabs === 1 ? 'tab' : 'tabs'}?`}
          confirmLabel="Delete"
          hint="Can't be undone. The pages stay in History."
          onConfirm={() =>
            void window.orbis.deleteWorkspace(ws.id).then((r) => r.ok && onDeleted(r.payload.state))
          }
          onCancel={() => setMode('view')}
        />
      </li>
    );
  }

  return (
    <li className="group relative">
      <button
        type="button"
        onClick={onSwitch}
        aria-current={active ? 'true' : undefined}
        className={[
          'flex h-9 w-full items-center gap-2.5 rounded-row px-2 text-left text-base',
          active ? 'bg-fill-strong text-text' : 'text-text-dim hover:bg-fill hover:text-text',
        ].join(' ')}
      >
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${WS_DOT[ws.color]}`} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{ws.name}</span>
        <span className="text-tiny tabular-nums text-text-faint group-hover:invisible">{tabs}</span>
      </button>
      <div className="absolute right-1 top-1/2 hidden -translate-y-1/2 items-center group-hover:flex">
        <IconButton label={`Rename ${ws.name}`} size="sm" onClick={() => setMode('rename')}>
          <Pencil size={12} />
        </IconButton>
        {canDelete && (
          <IconButton label={`Delete ${ws.name}`} size="sm" onClick={() => setMode('delete')}>
            <Trash2 size={12} />
          </IconButton>
        )}
      </div>
    </li>
  );
}

function NameForm({
  initial,
  placeholder,
  submitLabel,
  color,
  onSubmit,
  onCancel,
}: {
  initial: string;
  placeholder: string;
  submitLabel: string;
  /** When given, colour swatches are shown too (renaming). */
  color?: WorkspaceColor;
  onSubmit: (name: string, color?: WorkspaceColor) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial);
  const [picked, setPicked] = useState<WorkspaceColor | undefined>(color);
  const valid = name.trim().length > 0 && name.trim().length <= MAX_NAME;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSubmit(name.trim(), picked);
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
      className="mt-1 space-y-2 rounded-row bg-fill-strong p-2"
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={MAX_NAME}
        spellCheck={false}
        className="w-full bg-transparent text-base text-text outline-none placeholder:text-text-faint"
      />
      {picked && (
        <div className="flex gap-1.5" role="radiogroup" aria-label="Colour">
          {WORKSPACE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={c === picked}
              aria-label={c}
              onClick={() => setPicked(c)}
              className={[
                'h-4 w-4 rounded-full',
                WS_DOT[c],
                c === picked ? 'ring-2 ring-text ring-offset-1 ring-offset-overlay' : '',
              ].join(' ')}
            />
          ))}
        </div>
      )}
      <div className="flex justify-end gap-1">
        <IconButton label="Cancel" size="sm" onClick={onCancel}>
          <X size={13} />
        </IconButton>
        <Button variant="accent" size="sm" type="submit" disabled={!valid}>
          <Check size={13} /> {submitLabel}
        </Button>
      </div>
    </form>
  );
}
