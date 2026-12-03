/**
 * The user agent websites see.
 *
 * Electron's default names Electron and the app ("… Chrome/156.0 orbis/0.1.0
 * Electron/45.6.0 Safari/537.36"). Some sites treat that as an embedded web
 * view rather than a browser and refuse to work: Google sign-in is the best
 * known. ORBIS renders with the same Chromium as that Chrome version, so it
 * reports itself as that Chrome, as other Chromium-based browsers do.
 */
export function browserUserAgent(fallback: string): string {
  return fallback
    .replace(/ Electron\/\S+/g, '')
    .replace(/ orbis\/\S+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
