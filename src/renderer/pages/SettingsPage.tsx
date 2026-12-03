import type { BrowserState } from '../../shared/types';
import { Badge, Panel, PlannedNotice } from '../components/ui';
import { PageShell } from '../components/PageShell';

/**
 * Settings.
 *
 * Only two controls exist today, and both do something real. Everything else is
 * listed as planned rather than rendered as a toggle that silently does nothing.
 */
export function SettingsPage({
  state,
  sidebarCollapsed,
  inspectorOpen,
  onToggleSidebar,
  onToggleInspector,
}: {
  state: BrowserState;
  sidebarCollapsed: boolean;
  inspectorOpen: boolean;
  onToggleSidebar: () => void;
  onToggleInspector: () => void;
}) {
  return (
    <PageShell title="Settings" subtitle="ORBIS preferences and build information.">
      <div className="space-y-4">
        <Panel title="Appearance">
          <div className="divide-y divide-line-soft">
            <Row
              label="Collapse sidebar"
              description="Show the navigation rail as icons only."
              checked={sidebarCollapsed}
              onChange={onToggleSidebar}
            />
            <Row
              label="Show engine inspector"
              description="The panel showing this tab's history, the action log and the invariant verdict."
              checked={inspectorOpen}
              onChange={onToggleInspector}
            />
          </div>
        </Panel>

        <Panel title="Engine">
          <dl className="divide-y divide-line-soft">
            <Info label="History model" value="Array of entries plus a current-index marker, per tab" />
            <Info label="Invariants checked" value="10, after every action" />
            <Info label="Actions recorded" value={`${state.log.length} this session`} />
            <Info label="Persistence" value="None — state is in memory and resets on launch" />
          </dl>
        </Panel>

        <Panel title="Security">
          <dl className="divide-y divide-line-soft">
            <Info label="Context isolation" value="Enabled" tone="ok" />
            <Info label="Node integration in web content" value="Disabled" tone="ok" />
            <Info label="Renderer sandbox" value="Enabled for website views" tone="ok" />
            <Info label="IPC payloads" value="Validated in the main process" tone="ok" />
          </dl>
        </Panel>

        <div className="space-y-2">
          <PlannedNotice
            feature="Workspaces, tab groups and bookmarks"
            needs="Needs the workspace layer in the engine, plus persistence."
          />
          <PlannedNotice
            feature="Session Time Machine"
            needs="Needs snapshot storage. Distinct from history: a snapshot restores a browsing state, history records navigations."
          />
          <PlannedNotice
            feature="Split View, Focus Mode and the Research Assistant"
            needs="Split View needs a second live Chromium view; the assistant needs a provider abstraction and explicit consent before any page content leaves this machine."
          />
        </div>
      </div>
    </PageShell>
  );
}

function Row({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center gap-4 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-tiny text-text">{label}</p>
        <p className="mt-0.5 text-micro text-text-faint">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onChange}
        className={[
          'relative h-5 w-9 shrink-0 rounded-full ring-1 transition-colors',
          checked ? 'bg-accent/30 ring-accent/50' : 'bg-raised ring-line',
        ].join(' ')}
      >
        <span
          className={[
            'absolute top-0.5 h-4 w-4 rounded-full transition-transform',
            checked ? 'translate-x-[18px] bg-accent' : 'translate-x-0.5 bg-text-faint',
          ].join(' ')}
        />
      </button>
    </div>
  );
}

function Info({ label, value, tone }: { label: string; value: string; tone?: 'ok' }) {
  return (
    <div className="flex items-center gap-4 px-4 py-2.5">
      <dt className="min-w-0 flex-1 text-tiny text-text-dim">{label}</dt>
      <dd className="shrink-0 text-tiny text-text">
        {tone === 'ok' ? <Badge tone="ok">{value}</Badge> : value}
      </dd>
    </div>
  );
}
