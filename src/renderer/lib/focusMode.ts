import { useCallback, useEffect, useState } from 'react';
import { SUGGESTED_FOCUS_BLOCKS } from '../../shared/focus';

/**
 * Focus Mode: settings and the running session.
 *
 * A session hides the tab strip, the sidebar and the engine inspector, leaving
 * the page and the address bar, so browsing works exactly as before. It can
 * run for a set time and keep chosen sites closed. Settings are view
 * preferences, kept with the other layout choices in localStorage; the
 * session itself is not kept across restarts.
 */

export interface FocusSettings {
  /** Minutes a session lasts; 0 runs until ended. */
  minutes: number;
  hideTabs: boolean;
  hideSidebar: boolean;
  blockSites: boolean;
  blocked: string[];
}

export const FOCUS_DURATIONS = [25, 50, 90, 0] as const;

export const DEFAULT_FOCUS: FocusSettings = {
  minutes: 25,
  hideTabs: true,
  hideSidebar: true,
  blockSites: false,
  blocked: [...SUGGESTED_FOCUS_BLOCKS],
};

const KEY = 'orbis.focus';

function load(): FocusSettings {
  try {
    const raw = JSON.parse(
      window.localStorage.getItem(KEY) ?? 'null',
    ) as Partial<FocusSettings> | null;
    if (!raw || typeof raw !== 'object') return DEFAULT_FOCUS;
    return {
      minutes: FOCUS_DURATIONS.includes(raw.minutes as never)
        ? raw.minutes!
        : DEFAULT_FOCUS.minutes,
      hideTabs: typeof raw.hideTabs === 'boolean' ? raw.hideTabs : DEFAULT_FOCUS.hideTabs,
      hideSidebar:
        typeof raw.hideSidebar === 'boolean' ? raw.hideSidebar : DEFAULT_FOCUS.hideSidebar,
      blockSites: typeof raw.blockSites === 'boolean' ? raw.blockSites : DEFAULT_FOCUS.blockSites,
      blocked: Array.isArray(raw.blocked)
        ? raw.blocked.filter((s): s is string => typeof s === 'string')
        : DEFAULT_FOCUS.blocked,
    };
  } catch {
    return DEFAULT_FOCUS;
  }
}

/** The settings, saved on every change, shared by every caller through a storage event. */
export function useFocusSettings() {
  const [settings, setSettings] = useState<FocusSettings>(load);
  useEffect(() => {
    const onChange = () => setSettings(load());
    window.addEventListener('orbis-focus-settings', onChange);
    return () => window.removeEventListener('orbis-focus-settings', onChange);
  }, []);
  const update = useCallback((change: Partial<FocusSettings>) => {
    const next = { ...load(), ...change };
    window.localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event('orbis-focus-settings'));
  }, []);
  return [settings, update] as const;
}

export interface FocusSession {
  startedAt: number;
  /** When it ends by itself; null runs until ended. */
  endsAt: number | null;
  /** Taken from the settings when the session started. */
  hideTabs: boolean;
  hideSidebar: boolean;
  blocked: string[];
}

/** Start and end sessions; ends one by itself when its time is up. */
export function useFocusSession(settings: FocusSettings, onFinished: () => void) {
  const [session, setSession] = useState<FocusSession | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const start = useCallback(() => {
    const t = Date.now();
    setSession({
      startedAt: t,
      endsAt: settings.minutes > 0 ? t + settings.minutes * 60_000 : null,
      hideTabs: settings.hideTabs,
      hideSidebar: settings.hideSidebar,
      blocked: settings.blockSites ? settings.blocked : [],
    });
    setNow(t);
  }, [settings]);
  const end = useCallback(() => setSession(null), []);

  // The main process keeps blocked sites closed for exactly as long as a session runs.
  useEffect(() => {
    void window.orbis.setFocusBlocks(session && session.blocked.length ? session.blocked : null);
  }, [session]);

  useEffect(() => {
    if (!session) return;
    const timer = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (session.endsAt !== null && t >= session.endsAt) {
        setSession(null);
        onFinished();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session, onFinished]);

  return { session, now, start, end };
}

/** "24:13", or "1:02:05" past an hour. */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}
