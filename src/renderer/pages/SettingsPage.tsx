import { useEffect, useState } from 'react';
import type { BrowserState, PermissionKind, SitePermissions } from '../../shared/types';
import type { ClearDataRequest } from '../../shared/ipc';
import { Badge, Button, Panel, Confirm } from '../components/ui';
import { PageShell } from '../components/PageShell';
import { FOCUS_DURATIONS, useFocusSettings } from '../lib/focusMode';
import { parseSiteList, SUGGESTED_FOCUS_BLOCKS } from '../../shared/focus';
import { PROBLEM_LABEL, type AppInfo, type Problem } from '../../shared/feedback';
import { ASSISTANT_MODEL, looksLikeApiKey, type AssistantStatus } from '../../shared/assistant';
import { LegalDoc } from '../components/LegalDoc';
import { useUpdates } from '../lib/useUpdates';
import type { UpdateChannel, UpdateStatus } from '../../shared/updates';
import privacyPolicy from '../../../PRIVACY.md?raw';
import termsOfUse from '../../../TERMS.md?raw';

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
              description="The panel showing this tab's history and the invariant verdict."
              checked={inspectorOpen}
              onChange={onToggleInspector}
            />
          </div>
        </Panel>

        <UpdatesPanel />
        <FeedbackPanel />
        <FocusPanel />
        <AssistantPanel />
        <ShortcutsPanel />

        <Panel title="Engine">
          <dl className="divide-y divide-line-soft">
            <Info
              label="History model"
              value="Array of entries plus a current-index marker, per tab"
            />
            <Info label="Invariants checked" value="12, after every action" />
            <Info label="Actions recorded" value={`${state.nextLogSeq - 1} this session`} />
            <Info
              label="Saved on this computer"
              value="Open tabs, groups, history, bookmarks, session snapshots and site permissions"
            />
          </dl>
        </Panel>

        <ClearDataPanel />
        <SitePermissionsPanel state={state} />

        <Panel title="Security">
          <dl className="divide-y divide-line-soft">
            <Info label="Context isolation" value="Enabled" tone="ok" />
            <Info label="Node integration in web content" value="Disabled" tone="ok" />
            <Info label="Renderer sandbox" value="Enabled for every view" tone="ok" />
            <Info
              label="Who can call ORBIS's internal commands"
              value="Only the ORBIS interface"
              tone="ok"
            />
            <Info label="IPC payloads" value="Validated in the main process" tone="ok" />
            <Info
              label="Saved files (tabs, history, bookmarks, permissions)"
              value="Readable only by your account"
              tone="ok"
            />
            <Info label="Website storage" value="Separate from the ORBIS interface" tone="ok" />
            <Info
              label="Camera, microphone, location, notifications"
              value="Asked per site"
              tone="ok"
            />
          </dl>
        </Panel>

        <PrivacyPanel />
      </div>
    </PageShell>
  );
}

const PHASE_TEXT: Record<UpdateStatus['phase'], string> = {
  disabled: 'Development build: updates come from the source code, not from releases.',
  idle: 'Not checked since ORBIS started.',
  checking: 'Checking…',
  none: 'ORBIS is up to date.',
  available: 'A new version is available.',
  downloading: 'Downloading…',
  ready: 'Downloaded and verified. It installs when you restart ORBIS.',
  error: '',
};

/** The running version, the update channel, automatic checks, and a manual check. */
/**
 * Help and feedback. Reports go through the user's own browser, pre-filled and
 * editable; the problem list is what ORBIS noted on this computer and never sent.
 */
function FeedbackPanel() {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  useEffect(() => {
    void window.orbis.appInfo().then(setInfo);
    void window.orbis.listProblems().then(setProblems);
  }, []);
  return (
    <Panel title="Help and feedback">
      <div className="space-y-3 px-4 py-3.5">
        <p className="text-small leading-relaxed text-text-dim">
          Found a bug or have an idea? These open a new issue on GitHub in your web browser, with
          your ORBIS version and system filled in. You see everything before you submit it, and
          nothing is sent unless you do.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void window.orbis.openFeedback('bug')}>
            Report a problem
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void window.orbis.openFeedback('feature')}
          >
            Suggest a feature
          </Button>
        </div>
        {info && (
          <p className="text-tiny text-text-faint">
            ORBIS {info.version} · {info.os} · Electron {info.electron} · Chromium {info.chrome}
          </p>
        )}
      </div>
      <div className="border-t border-line-soft px-4 py-3.5">
        <div className="flex items-center gap-2">
          <p className="text-small text-text">Problems noted on this computer</p>
          <span className="text-tiny text-text-faint">
            {problems.length === 0 ? 'none' : `${problems.length} in the last 90 days`}
          </span>
          {problems.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              onClick={() => void window.orbis.clearProblems().then(setProblems)}
            >
              Clear
            </Button>
          )}
        </div>
        <p className="mt-0.5 text-tiny text-text-faint">
          When a page or part of ORBIS stops unexpectedly, ORBIS notes when and why here, without
          any web address. It is kept on this computer and included in a problem report only if you
          report one.
        </p>
        {problems.length > 0 && (
          <ul className="mt-2 space-y-0.5">
            {problems.slice(0, 5).map((p) => (
              <li key={p.at} className="flex gap-2 text-tiny">
                <span className="w-36 shrink-0 tabular-nums text-text-faint">
                  {new Date(p.at).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <span className="text-text-dim">
                  {PROBLEM_LABEL[p.kind]} ({p.reason})
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}

function UpdatesPanel() {
  const [status, setStatus] = useUpdates();
  if (!status) return null;
  const { phase, prefs, available } = status;
  const disabled = phase === 'disabled';
  const act = (a: 'check' | 'download' | 'install' | 'open-page') =>
    void window.orbis.updateAction(a).then(setStatus);
  const setChannel = (channel: UpdateChannel) =>
    void window.orbis.updateSetPrefs({ channel }).then(setStatus);
  const lastCheck = prefs.lastCheck ? new Date(prefs.lastCheck).toLocaleString() : 'Never';

  return (
    <Panel title="Updates" hint={`ORBIS ${status.version}`}>
      <dl className="divide-y divide-line-soft">
        <Info label="Version" value={status.version} />
        <Info label="Last checked" value={lastCheck} />
      </dl>
      {!disabled && (
        <div className="divide-y divide-line-soft border-t border-line-soft">
          <Row
            label="Check for updates automatically"
            description="Asks GitHub for the latest release a few times a day. The request carries nothing about you or your browsing; GitHub sees your IP address, as any website does."
            checked={prefs.autoCheck === true}
            onChange={() =>
              void window.orbis
                .updateSetPrefs({ autoCheck: prefs.autoCheck !== true })
                .then(setStatus)
            }
          />
          <div className="flex items-center gap-4 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-small text-text">Release channel</p>
              <p className="mt-0.5 text-tiny text-text-faint">
                Beta gets new versions earlier, before they are fully tested. Switching back to
                Stable keeps the beta until a newer stable version comes out; ORBIS never installs
                an older version.
              </p>
            </div>
            <div className="flex shrink-0 gap-1" role="group" aria-label="Release channel">
              {(['stable', 'beta'] as const).map((c) => (
                <Button
                  key={c}
                  size="sm"
                  variant={prefs.channel === c ? 'subtle' : 'ghost'}
                  onClick={() => setChannel(c)}
                >
                  {c === 'stable' ? 'Stable' : 'Beta'}
                  {prefs.channel === c ? ' ✓' : ''}
                </Button>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-line-soft px-4 py-3">
        <p
          className={`min-w-0 flex-1 text-small ${phase === 'error' ? 'text-danger' : 'text-text-dim'}`}
        >
          {phase === 'error'
            ? status.error
            : phase === 'available' && available
              ? `ORBIS ${available.version} is available.`
              : phase === 'downloading'
                ? `Downloading ORBIS ${available?.version ?? ''}… ${status.percent ?? 0}%`
                : PHASE_TEXT[phase]}
        </p>
        {phase === 'available' &&
          (status.canInstallInPlace ? (
            <Button size="sm" variant="accent" onClick={() => act('download')}>
              Download update
            </Button>
          ) : (
            <Button size="sm" variant="accent" onClick={() => act('open-page')}>
              Get it from GitHub
            </Button>
          ))}
        {phase === 'ready' && (
          <Button size="sm" variant="accent" onClick={() => act('install')}>
            Restart to update
          </Button>
        )}
        {!disabled && phase !== 'ready' && phase !== 'downloading' && (
          <Button size="sm" disabled={phase === 'checking'} onClick={() => act('check')}>
            Check now
          </Button>
        )}
      </div>
      {available && phase !== 'none' && (
        <div className="border-t border-line-soft px-4 py-3">
          <p className="text-tiny font-medium text-text-faint">
            What&apos;s new in {available.version}
            {available.date ? `, released ${new Date(available.date).toLocaleDateString()}` : ''}
          </p>
          <pre className="selectable mt-2 max-h-60 overflow-auto whitespace-pre-wrap font-sans text-small text-text-dim">
            {available.notes || 'This release has no notes.'}
          </pre>
        </div>
      )}
      {!disabled && !status.canInstallInPlace && (
        <p className="border-t border-line-soft px-4 py-3 text-tiny text-text-faint">
          This copy of ORBIS can't replace itself
          {navigator.userAgent.includes('Mac')
            ? ': macOS only lets an app update itself when it is signed with an Apple Developer ID, and this build is not.'
            : ': it was installed by your package manager.'}{' '}
          When a new version is out, ORBIS tells you and opens its download page. Your data stays
          when you install it.
        </p>
      )}
    </Panel>
  );
}

type Doc = 'privacy' | 'terms' | null;

/** What ORBIS collects (nothing), and the policies themselves, readable in full. */
function PrivacyPanel() {
  const [open, setOpen] = useState<Doc>(null);
  const toggle = (d: Exclude<Doc, null>) => setOpen((o) => (o === d ? null : d));
  return (
    <Panel title="Privacy">
      <dl className="divide-y divide-line-soft">
        <Info label="Telemetry and analytics" value="None" tone="ok" />
        <Info label="Crash reports" value="None" tone="ok" />
        <Info label="Data sent to the developers of ORBIS" value="None" tone="ok" />
        <Info
          label="Network requests of ORBIS's own"
          value="Research Assistant questions you ask (to Anthropic); update checks (to GitHub): automatic ones only if you agreed, or when you click Check now"
        />
        <Info label="Where your data lives" value="On this computer only" />
      </dl>
      <div className="flex gap-2 border-t border-line-soft px-4 py-3">
        <Button onClick={() => toggle('privacy')}>
          {open === 'privacy' ? 'Hide privacy policy' : 'Read privacy policy'}
        </Button>
        <Button onClick={() => toggle('terms')}>
          {open === 'terms' ? 'Hide terms of use' : 'Read terms of use'}
        </Button>
      </div>
      {open && (
        <div className="border-t border-line-soft px-5 py-4">
          <LegalDoc source={open === 'privacy' ? privacyPolicy : termsOfUse} />
        </div>
      )}
    </Panel>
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
  ['Start or end Focus Mode', `${MOD}⇧F`],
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

/** Focus Mode: what a session hides, how long it lasts, and which sites it keeps closed. */
/** The Research Assistant's API key: entered here, kept by the main process, never shown again. */
function AssistantPanel() {
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => void window.orbis.assistantStatus().then(setStatus), []);
  const changed = (s: AssistantStatus) => {
    setStatus(s);
    window.dispatchEvent(new Event('orbis-assistant-key'));
  };

  const save = () => {
    if (!looksLikeApiKey(draft)) {
      setError('That does not look like an Anthropic API key. Keys start with sk-ant-.');
      return;
    }
    void window.orbis.assistantSetKey(draft.trim()).then((s) => {
      if (!s) return setError('That key could not be saved.');
      setDraft('');
      setError(null);
      changed(s);
    });
  };

  return (
    <Panel title="Research Assistant" hint={`Claude (${ASSISTANT_MODEL}) through Anthropic's API`}>
      <div className="space-y-3 px-4 py-3.5">
        <p className="text-small leading-relaxed text-text-dim">
          The assistant summarises and answers questions about pages you have open. It uses your own
          Anthropic API key, and requests are billed to that account. Nothing is sent until you ask;
          then only the text of the pages listed under each answer is sent, with your question.
          Answers and questions are not saved. If the model declines a request, Anthropic retries it
          once on its recommended fallback model.
        </p>
        {status?.hasKey ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="ok">Key saved</Badge>
            <span className="text-tiny text-text-faint">
              {status.storage === 'encrypted'
                ? "Encrypted with this computer's keychain."
                : 'Kept in memory only: this system has no keychain, so you will be asked again after ORBIS restarts.'}
            </span>
            <span className="ml-auto">
              {confirming ? (
                <Confirm
                  question="Remove the key?"
                  confirmLabel="Remove"
                  onConfirm={() => {
                    setConfirming(false);
                    void window.orbis.assistantClearKey().then(changed);
                  }}
                  onCancel={() => setConfirming(false)}
                />
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setConfirming(true)}>
                  Remove key
                </Button>
              )}
            </span>
          </div>
        ) : (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <input
              type="password"
              value={draft}
              autoComplete="off"
              spellCheck={false}
              placeholder="sk-ant-…"
              aria-label="Anthropic API key"
              onChange={(e) => {
                setDraft(e.target.value);
                setError(null);
              }}
              className="selectable h-8 min-w-0 flex-1 rounded-control bg-fill px-3 font-mono text-small text-text outline-none ring-1 ring-line focus:ring-accent/50"
            />
            <Button type="submit" size="sm" variant="accent" disabled={!draft.trim()}>
              Save key
            </Button>
          </form>
        )}
        {error && <p className="text-tiny text-danger">{error}</p>}
        {status && !status.hasKey && (
          <p className="text-tiny text-text-faint">
            Create a key in the Anthropic Console, under API keys.{' '}
            {status.canEncrypt
              ? "It is stored encrypted with this computer's keychain."
              : 'This system has no keychain, so the key is kept only until ORBIS closes.'}
          </p>
        )}
      </div>
    </Panel>
  );
}

function FocusPanel() {
  const [f, update] = useFocusSettings();
  const [draft, setDraft] = useState(() => f.blocked.join('\n'));
  const saved = parseSiteList(draft);
  return (
    <Panel title="Focus Mode" hint="Applies from the next session">
      <div className="divide-y divide-line-soft">
        <div className="flex items-center gap-4 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-small text-text">Session length</p>
            <p className="mt-0.5 text-tiny text-text-faint">
              The session ends by itself when the time is up.
            </p>
          </div>
          <div className="flex gap-1" role="radiogroup" aria-label="Session length">
            {FOCUS_DURATIONS.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={f.minutes === m}
                onClick={() => update({ minutes: m })}
                className={[
                  'h-7 rounded-control px-2.5 text-small',
                  f.minutes === m
                    ? 'bg-accent/20 text-text ring-1 ring-accent/40'
                    : 'text-text-dim ring-1 ring-line hover:bg-fill-strong',
                ].join(' ')}
              >
                {m === 0 ? 'Until I stop' : `${m} min`}
              </button>
            ))}
          </div>
        </div>
        <Row
          label="Hide the tab strip"
          description="Ctrl+Tab and the Command Center still switch tabs."
          checked={f.hideTabs}
          onChange={() => update({ hideTabs: !f.hideTabs })}
        />
        <Row
          label="Hide the sidebar"
          description="The engine inspector is always hidden during a session."
          checked={f.hideSidebar}
          onChange={() => update({ hideSidebar: !f.hideSidebar })}
        />
        <Row
          label="Keep distracting sites closed"
          description="Pages on these sites don't open while a session runs. Tabs already on them are covered, not closed."
          checked={f.blockSites}
          onChange={() => update({ blockSites: !f.blockSites })}
        />
        {f.blockSites && (
          <div className="px-4 py-3">
            <label className="block text-tiny text-text-faint" htmlFor="focus-sites">
              One site per line. A site covers its subdomains.
            </label>
            <textarea
              id="focus-sites"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => {
                update({ blocked: saved });
                setDraft(saved.join('\n'));
              }}
              rows={5}
              spellCheck={false}
              className="selectable mt-2 w-full resize-y rounded-control bg-fill px-3 py-2 font-mono text-small text-text outline-none ring-1 ring-line focus:ring-accent/50"
            />
            <div className="mt-2 flex items-center gap-2">
              <span className="text-tiny text-text-faint">
                {saved.length} {saved.length === 1 ? 'site' : 'sites'}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const merged = [...new Set([...saved, ...SUGGESTED_FOCUS_BLOCKS])];
                  update({ blocked: merged });
                  setDraft(merged.join('\n'));
                }}
              >
                Add suggested sites
              </Button>
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}
