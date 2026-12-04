// Smoke-test an installed or packaged ORBIS: start it, check the interface
// loads, open a real page, check the engine recorded it with every invariant
// passing, then quit. Used by the Release workflow on each platform's build,
// and by hand on a downloaded installer.
//
//   node scripts/smoke-test.mjs <path to the ORBIS executable> [extra app flags…]
//
// Linux AppImage without FUSE:  APPIMAGE_EXTRACT_AND_RUN=1 node scripts/smoke-test.mjs ./ORBIS.AppImage
// Exit code 0 means every check passed.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [exe, ...extra] = process.argv.slice(2);
if (!exe) {
  console.error('Usage: node scripts/smoke-test.mjs <ORBIS executable> [flags…]');
  process.exit(2);
}

const PORT = 9555 + Math.floor(Math.random() * 300);
const profile = mkdtempSync(join(tmpdir(), 'orbis-smoke-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name, ok, info = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? `  (${info})` : ''}`);
};

// A page to open, served locally so the test needs no internet.
const site = createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end('<!doctype html><title>Smoke page</title><h1>ORBIS smoke test</h1>');
});
await new Promise((r) => site.listen(0, '127.0.0.1', r));
const pageUrl = `http://127.0.0.1:${site.address().port}/smoke`;

const app = spawn(
  exe,
  [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, ...extra],
  {
    stdio: ['ignore', 'ignore', 'pipe'],
  },
);
let stderr = '';
app.stderr.on('data', (d) => (stderr = (stderr + d).slice(-4000)));
let exited = null;
app.on('exit', (code) => (exited = code));

async function json(path) {
  const res = await fetch(`http://127.0.0.1:${PORT}${path}`);
  return res.json();
}

/** Evaluate an expression in the interface page over the DevTools protocol. */
async function evaluate(wsUrl, expression) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  const reply = new Promise((resolve) => {
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id === 1) resolve(msg);
    };
  });
  ws.send(
    JSON.stringify({
      id: 1,
      method: 'Runtime.evaluate',
      params: { expression, awaitPromise: true, returnByValue: true },
    }),
  );
  const msg = await reply;
  ws.close();
  if (msg.result?.exceptionDetails) throw new Error(msg.result.exceptionDetails.text);
  return msg.result?.result?.value;
}

try {
  // 1. It starts and its interface loads.
  let ui = null;
  for (let i = 0; i < 120 && !ui && exited === null; i++) {
    await sleep(500);
    try {
      ui = (await json('/json')).find((t) => t.type === 'page' && t.url.includes('index.html'));
    } catch {
      /* not listening yet */
    }
  }
  check('starts and shows its interface', !!ui, exited !== null ? `exited with ${exited}` : '');
  if (!ui) throw new Error('no interface');

  const version = (await json('/json/version')).Browser;
  check('reports a Chromium version', /Chrome\//.test(version ?? ''), version);

  // 2. The preload bridge and the engine answer.
  let state = null;
  for (let i = 0; i < 20 && !state; i++) {
    state = await evaluate(
      ui.webSocketDebuggerUrl,
      'window.orbis && window.orbis.getState()',
    ).catch(() => null);
    if (!state) await sleep(500);
  }
  check('the engine answers', !!state?.state?.tabOrder?.length);

  // 3. A real page opens and is recorded.
  const reply = await evaluate(
    ui.webSocketDebuggerUrl,
    `window.orbis.navigate(${JSON.stringify(pageUrl)})`,
  );
  check('accepts an address', reply?.ok === true, reply?.reason);
  let loaded = false;
  for (let i = 0; i < 40 && !loaded; i++) {
    await sleep(250);
    loaded = (await json('/json')).some((t) => t.url === pageUrl && t.title === 'Smoke page');
  }
  check('loads the page', loaded);
  const after = await evaluate(ui.webSocketDebuggerUrl, 'window.orbis.getState()');
  const tab = after.state.tabs[after.state.activeTabId];
  check(
    'records the visit in the tab history',
    tab.entries.some((e) => e.url === pageUrl),
    `${tab.entries.length} entries`,
  );
  check(
    'every action passed every invariant',
    after.state.log.every((r) => r.validation.ok),
    `${after.state.log.length} actions`,
  );
} catch (err) {
  check('smoke test ran', false, String(err?.message ?? err));
  if (stderr) console.log(stderr);
} finally {
  app.kill();
  site.close();
  await sleep(1000);
  rmSync(profile, { recursive: true, force: true });
}

console.log(failures ? `${failures} check(s) failed` : 'All checks passed');
process.exit(failures ? 1 : 0);
