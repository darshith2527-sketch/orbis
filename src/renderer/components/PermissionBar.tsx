import { Bell, Camera, MapPin, Mic, ShieldQuestion } from 'lucide-react';
import type { ReactNode } from 'react';
import type { PermissionKind, PermissionPrompt } from '../../shared/types';
import { Button } from './ui';

/**
 * A website asking to use a powerful feature. Shown under the toolbar, above
 * the page, for the tab on screen. The page waits until the user answers; the
 * answer is remembered for the site and can be changed in Settings.
 *
 * The question names the site as its origin (scheme, host and port), the
 * thing being trusted, not the page title, which the site controls.
 */

const WHAT: Record<PermissionKind, string> = {
  camera: 'use your camera',
  microphone: 'use your microphone',
  location: 'know your location',
  notifications: 'show notifications',
};

const ICON: Record<PermissionKind, ReactNode> = {
  camera: <Camera size={15} />,
  microphone: <Mic size={15} />,
  location: <MapPin size={15} />,
  notifications: <Bell size={15} />,
};

/** "use your camera and use your microphone" reads badly; join the asks naturally. */
export function describeRequest(kinds: readonly PermissionKind[]): string {
  if (kinds.includes('camera') && kinds.includes('microphone') && kinds.length === 2) {
    return 'use your camera and microphone';
  }
  const parts = kinds.map((k) => WHAT[k]);
  return parts.length <= 1
    ? (parts[0] ?? '')
    : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

export function PermissionBar({
  prompt,
  onDecide,
}: {
  prompt: PermissionPrompt;
  onDecide: (allow: boolean) => void;
}) {
  const site = prompt.origin.replace(/^https:\/\//, '');
  const insecure = prompt.origin.startsWith('http://');
  return (
    <div
      role="alertdialog"
      aria-label="Website permission request"
      className="orbis-slide-in flex shrink-0 items-center gap-3 border-b border-accent/25 bg-overlay px-4 py-2"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-control bg-accent/20 text-accent-soft">
        {prompt.kinds.length === 1 ? ICON[prompt.kinds[0]] : <ShieldQuestion size={15} />}
      </span>
      <p className="min-w-0 flex-1 text-small text-text">
        <span className="font-medium">{site}</span> wants to {describeRequest(prompt.kinds)}.
        {insecure && (
          <span className="ml-1 text-tiny text-warn">
            This site&apos;s connection is not secure.
          </span>
        )}
      </p>
      <Button variant="ghost" size="sm" onClick={() => onDecide(false)}>
        Block
      </Button>
      <Button variant="accent" size="sm" onClick={() => onDecide(true)}>
        Allow
      </Button>
    </div>
  );
}
