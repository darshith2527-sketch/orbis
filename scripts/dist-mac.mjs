// Build the macOS installers (Apple Silicon and Intel), signed as well as this
// machine allows, and say plainly which it was.
//
//  - Developer ID certificate available (in the keychain, or CSC_LINK on CI):
//    signed with it, under the hardened runtime. Notarized too when Apple
//    credentials are set (see INSTALL.md → "For maintainers").
//  - No certificate: ad-hoc signed. It runs on this Mac and installs elsewhere
//    with System Settings → Open Anyway, but it is not trusted by Gatekeeper.
//
// Run with `npm run dist:mac`. Extra arguments go to electron-builder.
import { execFileSync, spawnSync } from 'node:child_process';

// The Release workflow passes each signing secret as an empty string when it
// is not set. electron-builder reads an empty CSC_LINK as a path (the current
// folder) and fails, so empty values are removed as if never set.
const SIGNING_VARS = [
  'CSC_LINK',
  'CSC_KEY_PASSWORD',
  'APPLE_ID',
  'APPLE_APP_SPECIFIC_PASSWORD',
  'APPLE_TEAM_ID',
  'APPLE_API_KEY',
  'APPLE_API_KEY_ID',
  'APPLE_API_ISSUER',
  'APPLE_KEYCHAIN_PROFILE',
];
for (const name of SIGNING_VARS) if (process.env[name] === '') delete process.env[name];

const env = process.env;

function hasDeveloperId() {
  if (env.CSC_LINK) return true;
  try {
    const out = execFileSync('security', ['find-identity', '-v', '-p', 'codesigning'], {
      encoding: 'utf8',
    });
    return out.includes('Developer ID Application');
  } catch {
    return false;
  }
}

const notaryCredentials =
  (env.APPLE_ID && env.APPLE_APP_SPECIFIC_PASSWORD && env.APPLE_TEAM_ID) ||
  (env.APPLE_API_KEY && env.APPLE_API_KEY_ID && env.APPLE_API_ISSUER) ||
  env.APPLE_KEYCHAIN_PROFILE;

const signed = hasDeveloperId();
const args = ['--mac', ...process.argv.slice(2)];
if (!signed) args.push('-c.mac.identity=-');

console.log(
  signed
    ? notaryCredentials
      ? 'ORBIS: signing with your Developer ID and notarizing with Apple.'
      : 'ORBIS: signing with your Developer ID. NOT notarizing: no Apple credentials set.'
    : 'ORBIS: no Developer ID certificate found; ad-hoc signing (not trusted by Gatekeeper).',
);

const build = spawnSync('npx', ['electron-vite', 'build'], { stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);
const pack = spawnSync('npx', ['electron-builder', ...args], { stdio: 'inherit' });
process.exit(pack.status ?? 1);
