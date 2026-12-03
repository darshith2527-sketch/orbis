import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { WebContents } from 'electron';
import { PermissionStore, isWebOrigin } from '../../src/main/persistence/permissions';
import { PermissionGate, classify, originOf } from '../../src/main/browser/permissions';
import { describeRequest } from '../../src/renderer/components/PermissionBar';
import { isClearDataRequest } from '../../src/shared/ipc';

let dir: string;
let file: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'orbis-perm-'));
  file = join(dir, 'permissions.json');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const SITE = 'https://meet.example.com';
const page = {} as WebContents;
const stranger = {} as WebContents;

function gate(store = new PermissionStore(file)) {
  let changes = 0;
  const g = new PermissionGate(store, (wc) => (wc === page ? 'tab-1' : null), () => changes++);
  return { g, store, changes: () => changes };
}

function ask(g: PermissionGate, permission: string, mediaTypes: string[] = [], url = `${SITE}/room`) {
  const answers: boolean[] = [];
  g.request(page, permission, mediaTypes, url, (granted) => answers.push(granted));
  return answers;
}

describe('classifying a request', () => {
  it('lets pages use harmless features without asking', () => {
    for (const p of ['fullscreen', 'clipboard-sanitized-write', 'pointerLock']) expect(classify(p)).toBe('allow');
  });

  it('asks for camera, microphone, location and notifications', () => {
    expect(classify('media', ['video', 'audio'])).toEqual(['camera', 'microphone']);
    expect(classify('media', ['audio'])).toEqual(['microphone']);
    expect(classify('geolocation')).toEqual(['location']);
    expect(classify('notifications')).toEqual(['notifications']);
  });

  it('refuses everything else', () => {
    for (const p of ['clipboard-read', 'hid', 'serial', 'usb', 'midiSysex', 'display-capture', 'openExternal', 'unknown']) {
      expect(classify(p)).toBe('deny');
    }
    expect(classify('media', [])).toBe('deny');
  });
});

describe('PermissionGate', () => {
  it('asks once, and remembers Allow for the site', () => {
    const { g, store } = gate();
    const first = ask(g, 'media', ['video']);
    expect(first).toEqual([]); // waiting for the user
    const [prompt] = g.list();
    expect(prompt).toMatchObject({ tabId: 'tab-1', origin: SITE, kinds: ['camera'] });
    g.decide(prompt.id, true);
    expect(first).toEqual([true]);
    expect(store.get(SITE, 'camera')).toBe('allow');
    expect(ask(g, 'media', ['video'])).toEqual([true]); // no second question
    expect(g.list()).toEqual([]);
  });

  it('remembers Block, and never asks again', () => {
    const { g } = gate();
    const a = ask(g, 'geolocation');
    g.decide(g.list()[0].id, false);
    expect(a).toEqual([false]);
    expect(ask(g, 'geolocation')).toEqual([false]);
    expect(g.list()).toEqual([]);
  });

  it('keeps decisions per site, not per page', () => {
    const { g } = gate();
    ask(g, 'geolocation');
    g.decide(g.list()[0].id, true);
    expect(ask(g, 'geolocation', [], `${SITE}/other/page`)).toEqual([true]);
    expect(ask(g, 'geolocation', [], 'https://evil.example.org/')).toEqual([]);
    expect(ask(g, 'geolocation', [], 'http://meet.example.com/')).toEqual([]); // http is another site
  });

  it('asks only for what is not decided yet', () => {
    const { g } = gate();
    ask(g, 'media', ['video']);
    g.decide(g.list()[0].id, true);
    const both = ask(g, 'media', ['video', 'audio']);
    expect(g.list()[0].kinds).toEqual(['microphone']);
    g.decide(g.list()[0].id, true);
    expect(both).toEqual([true]);
  });

  it('a block on one part refuses the whole request', () => {
    const { g } = gate();
    ask(g, 'media', ['audio']);
    g.decide(g.list()[0].id, false);
    expect(ask(g, 'media', ['video', 'audio'])).toEqual([false]);
  });

  it('shares one question when a page asks repeatedly', () => {
    const { g } = gate();
    const a = ask(g, 'notifications');
    const b = ask(g, 'notifications');
    expect(g.list()).toHaveLength(1);
    g.decide(g.list()[0].id, true);
    expect([a, b]).toEqual([[true], [true]]);
  });

  it('refuses, without remembering, when the tab navigates away or closes', () => {
    const { g, store } = gate();
    const a = ask(g, 'geolocation');
    g.dropTab('tab-1');
    expect(a).toEqual([false]);
    expect(g.list()).toEqual([]);
    expect(store.get(SITE, 'location')).toBeNull();
  });

  it('refuses requests from anything that is not a tab, or not a web page', () => {
    const { g } = gate();
    const answers: boolean[] = [];
    g.request(stranger, 'geolocation', [], `${SITE}/`, (x) => answers.push(x));
    g.request(page, 'geolocation', [], 'file:///etc/passwd', (x) => answers.push(x));
    g.request(page, 'geolocation', [], undefined, (x) => answers.push(x));
    expect(answers).toEqual([false, false, false]);
    expect(g.list()).toEqual([]);
  });

  it('checks without asking: only remembered Allow passes', () => {
    const { g } = gate();
    expect(g.check('geolocation', [], SITE)).toBe(false);
    ask(g, 'geolocation');
    g.decide(g.list()[0].id, true);
    expect(g.check('geolocation', [], SITE)).toBe(true);
    expect(g.check('fullscreen', [], SITE)).toBe(true);
    expect(g.check('usb', [], SITE)).toBe(false);
  });

  it('ignores an answer to a question that no longer exists', () => {
    const { g } = gate();
    expect(g.decide(99, true)).toBe(false);
  });
});

describe('PermissionStore', () => {
  it('survives a restart and can be reset per site', () => {
    const a = new PermissionStore(file);
    a.set(SITE, ['camera', 'microphone'], 'allow');
    a.set('https://b.com', ['location'], 'block');
    const b = new PermissionStore(file);
    b.load();
    expect(b.list()).toEqual([
      { origin: 'https://b.com', decisions: { location: 'block' } },
      { origin: SITE, decisions: { camera: 'allow', microphone: 'allow' } },
    ]);
    b.reset(SITE);
    expect(b.get(SITE, 'camera')).toBeNull();
    b.clear();
    expect(b.list()).toEqual([]);
  });

  it('refuses origins that are not web origins', () => {
    const s = new PermissionStore(file);
    expect(s.set('file://', ['camera'], 'allow')).toBe(false);
    expect(s.set('https://a.com/path', ['camera'], 'allow')).toBe(false);
  });

  it('sets a corrupt file aside, and drops bad entries from a good one', () => {
    writeFileSync(file, 'nope');
    new PermissionStore(file).load();
    expect(readdirSync(dir).some((f) => f.startsWith('permissions.json.corrupt-'))).toBe(true);

    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        sites: {
          [SITE]: { camera: 'allow', microphone: 'maybe', usb: 'allow' },
          'javascript:alert(1)': { camera: 'allow' },
        },
      }),
    );
    const s = new PermissionStore(file);
    s.load();
    expect(s.list()).toEqual([{ origin: SITE, decisions: { camera: 'allow' } }]);
  });
});

describe('helpers', () => {
  it('origins', () => {
    expect(originOf('https://a.com:8443/x?y')).toBe('https://a.com:8443');
    expect(originOf('about:blank')).toBeNull();
    expect(isWebOrigin('https://a.com')).toBe(true);
    expect(isWebOrigin('https://a.com/')).toBe(false);
  });

  it('describes a request in plain words', () => {
    expect(describeRequest(['camera', 'microphone'])).toBe('use your camera and microphone');
    expect(describeRequest(['location'])).toBe('know your location');
    expect(describeRequest(['camera', 'location', 'notifications'])).toBe(
      'use your camera, know your location and show notifications',
    );
  });

  it('accepts only complete clear-data requests that choose something', () => {
    const none = { history: false, siteData: false, cache: false, bookmarks: false, permissions: false };
    expect(isClearDataRequest({ ...none, cache: true })).toBe(true);
    expect(isClearDataRequest(none)).toBe(false);
    expect(isClearDataRequest({ cache: true })).toBe(false);
    expect(isClearDataRequest({ ...none, cache: 'yes' })).toBe(false);
    expect(isClearDataRequest({ ...none, cache: true, extra: true })).toBe(false);
  });
});
