import { describe, expect, it } from 'vitest';
import { browserUserAgent } from '../../src/main/browser/user-agent';

describe('the user agent websites see', () => {
  it('drops the Electron and app tokens, leaving the Chrome user agent', () => {
    const electron =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) orbis/0.1.0 Chrome/156.0.8078.114 Electron/45.6.0 Safari/537.36';
    expect(browserUserAgent(electron)).toBe(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.8078.114 Safari/537.36',
    );
  });

  it('leaves a user agent without those tokens unchanged', () => {
    const chrome =
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.8078.114 Safari/537.36';
    expect(browserUserAgent(chrome)).toBe(chrome);
  });
});
