/**
 * Who may call ORBIS's privileged IPC.
 *
 * Only the ORBIS interface may: its own document, loaded from the app bundle
 * (or, in development, from the dev server). Websites run in separate,
 * sandboxed views with no preload and no bridge, so they cannot reach these
 * channels today. The check makes that a rule rather than an accident: if a
 * page ever did reach IPC, or the interface were navigated away, every call is
 * refused.
 *
 * Pure, so it is unit-tested without Electron.
 */
export function isTrustedSender(
  frameUrl: string | undefined,
  rendererFile: string,
  devServer?: string,
): boolean {
  if (!frameUrl) return false;
  let url: URL;
  try {
    url = new URL(frameUrl);
  } catch {
    return false;
  }
  if (devServer) {
    try {
      const dev = new URL(devServer);
      if (url.origin === dev.origin) return true;
    } catch {
      // A malformed dev server address trusts nothing.
    }
  }
  if (url.protocol !== 'file:') return false;
  // Compare the document path exactly; a query or fragment does not change the document.
  return url.pathname === new URL(rendererFile).pathname;
}

/** Only web addresses leave ORBIS for the system browser; never file:, smb:, custom schemes. */
export function isSafeExternalUrl(raw: string): boolean {
  try {
    const { protocol } = new URL(raw);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}
