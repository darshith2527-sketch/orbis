import { describe, expect, it } from 'vitest';
import {
  MAX_QUESTION,
  buildUserMessage,
  cleanHistory,
  clipText,
  isAssistantRequest,
  looksLikeApiKey,
} from '../../src/shared/assistant';

describe('research assistant helpers', () => {
  it('tidies page text and cuts it at the limit', () => {
    expect(clipText('a  \t b\r\n\n\n\nc')).toEqual({ text: 'a b\n\nc', truncated: false });
    expect(clipText('x'.repeat(50), 10)).toEqual({ text: 'x'.repeat(10), truncated: true });
  });

  it('numbers each source and escapes its attributes', () => {
    const m = buildUserMessage(
      [{ n: 1, title: 'A "quoted" <title>', url: 'https://a.com/?x=1&y=2', text: 'Body' }],
      'What?',
    );
    expect(m).toContain(
      '<source n="1" title="A &quot;quoted&quot; &lt;title>" url="https://a.com/?x=1&amp;y=2">',
    );
    expect(m.endsWith('What?')).toBe(true);
  });

  it('keeps earlier turns alternating, starting with the user and ending with the assistant', () => {
    expect(
      cleanHistory([
        { role: 'assistant', text: 'stray' },
        { role: 'user', text: 'q1' },
        { role: 'user', text: 'q1 again' },
        { role: 'assistant', text: 'a1' },
        { role: 'system', text: 'no' },
        { role: 'user', text: '' },
        { role: 'user', text: 'q2' },
      ]),
    ).toEqual([
      { role: 'user', text: 'q1' },
      { role: 'assistant', text: 'a1' },
    ]);
    expect(cleanHistory('nope')).toEqual([]);
  });

  it('accepts only well-formed requests', () => {
    const ok = {
      requestId: 'q-1',
      kind: 'ask',
      question: 'Why?',
      includeOtherTabs: false,
      history: [],
    };
    expect(isAssistantRequest(ok)).toBe(true);
    expect(isAssistantRequest({ ...ok, kind: 'summarize', question: '' })).toBe(true);
    expect(isAssistantRequest({ ...ok, question: '  ' })).toBe(false);
    expect(isAssistantRequest({ ...ok, question: 'x'.repeat(MAX_QUESTION + 1) })).toBe(false);
    expect(isAssistantRequest({ ...ok, requestId: '../x' })).toBe(false);
    expect(isAssistantRequest(null)).toBe(false);
  });

  it('recognises the shape of an Anthropic key', () => {
    expect(looksLikeApiKey('sk-ant-api03-' + 'a'.repeat(40))).toBe(true);
    expect(looksLikeApiKey('sk-proj-123')).toBe(false);
    expect(looksLikeApiKey(42)).toBe(false);
  });
});
