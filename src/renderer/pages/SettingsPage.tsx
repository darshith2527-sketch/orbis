import { useEffect, useState } from 'react';
import type { BrowserState, PermissionKind, SitePermissions } from '../../shared/types';
import type { ClearDataRequest } from '../../shared/ipc';
import { Badge, Button, Panel, PlannedNotice, Confirm } from '../components/ui';
import { PageShell } from '../components/PageShell';

/**
 * Settings.
 *
 * Every control here does something real. Features that don't exist yet are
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

        <ShortcutsPanel />

        <Panel title="Engine">
          <dl className="divide-y divide-line-soft">
            <Info
              label="History model"
              value="Array of entries plus a current-index marker, per tab"
            />
            <Info label="Invariants checked" value="10, after every action" />
            <Info label="Actions recorded" value={`${state.log.length} this session`} />
            <Info
              label="Saved on this computer"
              value="Open tabs, history, bookmarks and site permissions"
            />
          </dl>
        </Panel>

        <ClearDataPanel />
        <SitePermissionsPanel state={state} />

        <Panel title="Security">
          <dl className="divide-y divide-line-soft">
            <Info label="Context isolation" value="Enabled" tone="ok" />
            <Info label="Node integration in web content" value="Disabled" tone="ok" />
            <Info label="Renderer sandbox" value="Enabled for website views" tone="ok" />
            <Info label="IPC payloads" value="Validated in the main process" tone="ok" />
            <Info label="Website storage" value="Separate from the ORBIS interface" tone="ok" />
            <Info
              label="Camera, microphone, location, notifications"
              value="Asked per site"
              tone="ok"
            />
          </dl>
        </Panel>

        <div className="space-y-2">
          <PlannedNotice
            feature="Workspaces and tab groups"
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
        <p className="text-small text-text">{label}</p>
        <p className="mt-0.5 text-tiny text-text-faint">{description}</p>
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
            'absolute left-0 top-0.5 h-4 w-4 rounded-full transition-transform',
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
      <dt className="min-w-0 flex-1 text-small text-text-dim">{label}</dt>
      <dd className="shrink-0 text-small text-text">
        {tone === 'ok' ? <Badge tone="ok">{value}</Badge> : value}
      </dd>
    </div>
  );
}

const CLEAR_OPTIONS: { key: keyof ClearDataRequest; label: string; description: string }[] = [
  {
    key: 'history',
    label: 'Browsing history',
    description: 'Every page you have visited. Open tabs keep their Back and Forward.',
  },
  {
    key: 'siteData',
    label: 'Cookies and site data',
    description: 'Signs you out of websites and deletes what they stored on this computer.',
  },
  {
    key: 'cache',
    label: 'Cached images and files',
    description: 'Copies kept to load pages faster. Sites may load slower the next time.',
  },
  {
    key: 'permissions',
    label: 'Site permissions',
    description: 'Every Allow and Block you chose. Sites will ask again.',
  },
  { key: 'bookmarks', label: 'Bookmarks', description: 'Every saved page.' },
];

const NOTHING: ClearDataRequest = {
  history: false,
  siteData: false,
  cache: false,
  permissions: false,
  bookmarks: false,
};

/** Choose what to delete, confirm, delete. Nothing is preselected that can't be recovered. */
function ClearDataPanel() {
  const [chosen, setChosen] = useState<ClearDataRequest>({
    ...NOTHING,
    history: true,
    cache: true,
  });
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<'idle' | 'working' | 'done' | 'failed'>('idle');
  const any = Object.values(chosen).some(Boolean);
  const count = Object.values(chosen).filter(Boolean).length;

  const clear = () => {
    setConfirming(false);
    setStatus('working');
    void window.orbis
      .clearBrowsingData(chosen)
      .then((r) => setStatus(r.ok ? 'done' : 'failed'))
      .catch(() => setStatus('failed'));
  };

  return (
    <Panel title="Clear browsing data">
      <div className="divide-y divide-line-soft">
        {CLEAR_OPTIONS.map((o) => (
          <label
            key={o.key}
            className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-fill-strong/50"
          >
            <input
              type="checkbox"
              checked={chosen[o.key]}
              onChange={(e) => {
                setChosen((c) => ({ ...c, [o.key]: e.target.checked }));
                setConfirming(false);
                setStatus('idle');
              }}
              className="h-4 w-4 shrink-0"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-small text-text">{o.label}</span>
              <span className="block text-tiny text-text-faint">{o.description}</span>
            </span>
          </label>
        ))}
        <div className="flex items-center gap-2 px-4 py-3">
          {confirming ? (
            <Confirm
              question={`Delete ${count} ${count === 1 ? 'kind' : 'kinds'} of data? This can't be undone.`}
              confirmLabel="Delete"
              onConfirm={clear}
              onCancel={() => setConfirming(false)}
            />
          ) : (
            <Button
              size="sm"
              disabled={!any || status === 'working'}
              onClick={() => setConfirming(true)}
            >
              {status === 'working' ? 'Clearing…' : 'Clear selected data…'}
            </Button>
          )}
          {status === 'done' && !confirming && <span className="text-small text-ok">Cleared.</span>}
          {status === 'failed' && !confirming && (
            <span className="text-small text-danger">
              Something went wrong. Nothing may have been cleared.
            </span>
          )}
        </div>
      </div>
    </Panel>
  );
}

const KIND_LABEL: Record<PermissionKind, string> = {
  camera: 'Camera',
  microphone: 'Microphone',
  location: 'Location',
  notifications: 'Notifications',
};

/** Every site with a remembered Allow or Block, and a way to make it ask again. */
function SitePermissionsPanel({ state }: { state: BrowserState }) {
  const [sites, setSites] = useState<SitePermissions[] | null>(null);
  // Re-read on state changes: a decision made in a prompt shows up here.
  useEffect(() => {
    let current = true;
    void window.orbis.getSitePermissions().then((s) => current && setSites(s));
    return () => {
      current = false;
    };
  }, [state]);

  return (
    <Panel title="Site permissions">
      {sites === null ? null : sites.length === 0 ? (
        <p className="px-4 py-3 text-small text-text-faint">
          No site has asked yet. When a site wants your camera, microphone, location or to send
          notifications, ORBIS asks you first and remembers your answer here.
        </p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {sites.map((s) => (
            <li key={s.origin} className="flex items-center gap-3 px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-small text-text">{s.origin}</span>
                <span className="mt-1 flex flex-wrap gap-1.5">
                  {(Object.entries(s.decisions) as [PermissionKind, string][]).map(([k, d]) => (
                    <Badge key={k} tone={d === 'allow' ? 'ok' : 'danger'}>
                      {KIND_LABEL[k]}: {d === 'allow' ? 'Allowed' : 'Blocked'}
                    </Badge>
                  ))}
                </span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                title="Forget these choices; the site will ask again"
                onClick={() => void window.orbis.resetSitePermissions(s.origin).then(setSites)}
              >
                Reset
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** The modifier key as this platform labels it. */
const MOD = navigator.userAgent.includes('Mac') ? '⌘' : 'Ctrl+';

const SHORTCUTS: [string, string][] = [
  ['New tab', `${MOD}T`],
  ['Close tab', `${MOD}W`],
  ['Next / previous tab', 'Ctrl+Tab / Ctrl+Shift+Tab'],
  ['Go to tab 1–8 / last tab', `${MOD}1–8 / ${MOD}9`],
  ['Back / Forward', `${MOD}[ / ${MOD}]`],
  ['Reload', `${MOD}R`],
  ['Address bar', `${MOD}L`],
  ['Command Center', `${MOD}K`],
  ['Bookmark this page', `${MOD}D`],
];

/** Every shortcut ORBIS handles. They also work while a web page has focus. */
function ShortcutsPanel() {
  return (
    <Panel title="Keyboard shortcuts" hint="Also work while a web page has focus">
      <dl className="grid gap-x-8 sm:grid-cols-2">
        {SHORTCUTS.map(([label, keys]) => (
          <div
            key={label}
            className="flex items-center gap-3 border-b border-line-soft px-5 py-2.5"
          >
            <dt className="min-w-0 flex-1 truncate text-base text-text-dim">{label}</dt>
            <dd>
              <kbd className="rounded-md bg-fill-strong px-1.5 py-0.5 font-sans text-small text-text">
                {keys}
              </kbd>
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
