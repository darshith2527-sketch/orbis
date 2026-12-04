import { Download, RefreshCw, Sparkles } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { UpdateStatus } from '../../shared/updates';
import { Button } from './ui';

/**
 * The one place updates speak up, under the toolbar:
 *  - once, on first launch: may ORBIS check for updates?
 *  - a new version is available, downloading, or ready to install.
 *  - a download that failed (a failed background check stays quiet; Settings
 *    shows it).
 * "Later" hides the bar for that version until ORBIS restarts.
 */
export function UpdateBar({
  status,
  onChange,
}: {
  status: UpdateStatus;
  onChange: (s: UpdateStatus | undefined) => void;
}) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const { phase, available, prefs } = status;
  if (phase === 'disabled') return null;

  if (prefs.autoCheck === null) {
    return (
      <Bar icon={<RefreshCw size={15} />} label="Automatic update checks">
        <p className="min-w-0 flex-1 text-small text-text">
          Check for new versions of ORBIS automatically?{' '}
          <span className="text-text-dim">
            ORBIS would ask GitHub for the latest release a few times a day. The request carries
            nothing about you or your browsing, though GitHub sees your IP address, as any website
            does. You can change this in Settings.
          </span>
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void window.orbis.updateSetPrefs({ autoCheck: false }).then(onChange)}
        >
          No
        </Button>
        <Button
          variant="accent"
          size="sm"
          onClick={() => void window.orbis.updateSetPrefs({ autoCheck: true }).then(onChange)}
        >
          Check automatically
        </Button>
      </Bar>
    );
  }

  if (!available || dismissed === available.version) return null;
  const later = (
    <Button variant="ghost" size="sm" onClick={() => setDismissed(available.version)}>
      Later
    </Button>
  );
  const act = (a: 'download' | 'install' | 'open-page' | 'check') =>
    void window.orbis.updateAction(a).then(onChange);

  let body: ReactNode = null;
  if (phase === 'available') {
    body = (
      <>
        <p className="min-w-0 flex-1 text-small text-text">
          <span className="font-medium">ORBIS {available.version}</span> is available. You have{' '}
          {status.version}.
        </p>
        {available.notes && (
          <Button variant="ghost" size="sm" onClick={() => setNotesOpen((o) => !o)}>
            {notesOpen ? 'Hide notes' : "What's new"}
          </Button>
        )}
        {later}
        {status.canInstallInPlace ? (
          <Button variant="accent" size="sm" onClick={() => act('download')}>
            Download update
          </Button>
        ) : (
          <Button variant="accent" size="sm" onClick={() => act('open-page')}>
            Get it from GitHub
          </Button>
        )}
      </>
    );
  } else if (phase === 'downloading') {
    body = (
      <>
        <p className="min-w-0 flex-1 text-small text-text">
          Downloading ORBIS {available.version}… {status.percent ?? 0}%
        </p>
        <div
          className="h-1.5 w-40 overflow-hidden rounded-full bg-fill"
          role="progressbar"
          aria-valuenow={status.percent ?? 0}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="h-full bg-accent" style={{ width: `${status.percent ?? 0}%` }} />
        </div>
      </>
    );
  } else if (phase === 'ready') {
    body = (
      <>
        <p className="min-w-0 flex-1 text-small text-text">
          <span className="font-medium">ORBIS {available.version}</span> is downloaded and verified.
          It installs when you restart; your tabs and data stay as they are.
        </p>
        {later}
        <Button variant="accent" size="sm" onClick={() => act('install')}>
          Restart to update
        </Button>
      </>
    );
  } else if (phase === 'error') {
    body = (
      <>
        <p className="min-w-0 flex-1 text-small text-text">{status.error}</p>
        {later}
        <Button variant="subtle" size="sm" onClick={() => act('open-page')}>
          Release page
        </Button>
        <Button variant="accent" size="sm" onClick={() => act('check')}>
          Try again
        </Button>
      </>
    );
  } else {
    return null;
  }

  return (
    <div className="shrink-0">
      <Bar
        icon={
          phase === 'error' ? (
            <RefreshCw size={15} />
          ) : phase === 'ready' ? (
            <Sparkles size={15} />
          ) : (
            <Download size={15} />
          )
        }
        label="ORBIS update"
      >
        {body}
      </Bar>
      {notesOpen && phase === 'available' && (
        <pre className="selectable max-h-48 overflow-auto whitespace-pre-wrap border-b border-line-soft bg-overlay px-14 py-3 font-sans text-small text-text-dim">
          {available.notes}
        </pre>
      )}
    </div>
  );
}

function Bar({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="orbis-slide-in flex shrink-0 items-center gap-3 border-b border-accent/25 bg-overlay px-4 py-2"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-control bg-accent/20 text-accent-soft">
        {icon}
      </span>
      {children}
    </div>
  );
}
