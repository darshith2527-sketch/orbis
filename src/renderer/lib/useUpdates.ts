import { useEffect, useState } from 'react';
import type { UpdateStatus } from '../../shared/updates';

/** Where updates stand, kept current by the main process's update events. */
export function useUpdates(): [UpdateStatus | null, (s: UpdateStatus | undefined) => void] {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  useEffect(() => {
    let current = true;
    void window.orbis.updateStatus().then((s) => {
      if (current && s) setStatus(s);
    });
    const off = window.orbis.onUpdateStatus(setStatus);
    return () => {
      current = false;
      off();
    };
  }, []);
  return [status, (s) => s && setStatus(s)];
}
