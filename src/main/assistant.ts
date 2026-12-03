import Anthropic from '@anthropic-ai/sdk';
import { safeStorage, type WebContents } from 'electron';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  ASSISTANT_MAX_TOKENS,
  ASSISTANT_MODEL,
  MAX_OTHER_TABS,
  SUMMARY_QUESTION,
  SYSTEM_PROMPT,
  TOTAL_TEXT_LIMIT,
  buildUserMessage,
  cleanHistory,
  clipText,
  type AssistantEvent,
  type AssistantFailure,
  type AssistantRequest,
  type AssistantSource,
  type AssistantStatus,
} from '../shared/assistant';

/**
 * The Research Assistant's main-process side.
 *
 * The API key never reaches the window. It is kept encrypted with the
 * operating system's keychain (Electron safeStorage) where one is available;
 * otherwise only in memory until ORBIS closes, and the Settings page says so.
 *
 * A question reads the text of the pages it is about — innerText, in an
 * isolated world so the page's own scripts can't see or alter the read — and
 * sends it with the question to Claude. The answer streams back as events.
 *
 * Requests use server-side fallbacks (`fallbacks: 'default'`): if the model
 * declines a request on safety grounds, the API retries it on the fallback
 * model Anthropic recommends, within the same call.
 */

const ISOLATED_WORLD = 1077;

export interface PageReader {
  /** The tabs to read, current tab first: id, title, address and contents. */
  tabs(
    includeOthers: boolean,
  ): { tabId: string; title: string; url: string; wc: WebContents | null }[];
}

export class AssistantService {
  private memoryKey: string | null = null;
  private client: Anthropic | null = null;
  private running = new Map<string, { abort: () => void }>();

  constructor(
    private readonly keyFile: string,
    private readonly send: (e: AssistantEvent) => void,
  ) {}

  status(): AssistantStatus {
    const canEncrypt = safeStorage.isEncryptionAvailable();
    if (this.memoryKey) return { hasKey: true, storage: 'memory', canEncrypt };
    return {
      hasKey: existsSync(this.keyFile),
      storage: existsSync(this.keyFile) ? 'encrypted' : null,
      canEncrypt,
    };
  }

  setKey(key: string): AssistantStatus {
    this.client = null;
    if (safeStorage.isEncryptionAvailable()) {
      mkdirSync(dirname(this.keyFile), { recursive: true });
      writeFileSync(this.keyFile, safeStorage.encryptString(key.trim()), { mode: 0o600 });
      this.memoryKey = null;
    } else {
      this.memoryKey = key.trim();
    }
    return this.status();
  }

  clearKey(): AssistantStatus {
    this.client = null;
    this.memoryKey = null;
    rmSync(this.keyFile, { force: true });
    return this.status();
  }

  cancel(requestId: string): void {
    this.running.get(requestId)?.abort();
  }

  private key(): string | null {
    if (this.memoryKey) return this.memoryKey;
    if (!existsSync(this.keyFile) || !safeStorage.isEncryptionAvailable()) return null;
    try {
      return safeStorage.decryptString(readFileSync(this.keyFile));
    } catch {
      return null;
    }
  }

  async ask(req: AssistantRequest, reader: PageReader): Promise<void> {
    const { requestId } = req;
    const fail = (reason: AssistantFailure, message?: string) =>
      this.send({ requestId, type: 'error', reason, message });

    const key = this.key();
    if (!key) return fail('NO_KEY');

    // Read the pages. The current tab must have one; others are read if asked.
    const tabs = reader.tabs(req.includeOtherTabs);
    const current = tabs[0];
    if (!current?.wc || !/^https?:/.test(current.url)) return fail('NO_PAGE');
    const others = tabs
      .slice(1)
      .filter((t) => t.wc && /^https?:/.test(t.url))
      .slice(0, MAX_OTHER_TABS);

    const sources: (AssistantSource & { text: string })[] = [];
    let budget = TOTAL_TEXT_LIMIT;
    for (const t of [current, ...others]) {
      if (budget <= 0) break;
      const raw = await readText(t.wc!);
      if (!raw.trim() && t !== current) continue;
      const clipped = clipText(raw, Math.min(budget, 40_000));
      budget -= clipped.text.length;
      sources.push({
        n: sources.length + 1,
        tabId: t.tabId,
        title: t.title || t.url,
        url: t.url,
        chars: clipped.text.length,
        truncated: clipped.truncated,
        text: clipped.text || '(This page has no readable text.)',
      });
    }
    this.send({
      requestId,
      type: 'sources',
      sources: sources.map(({ text: _text, ...s }) => s),
    });

    const question = req.kind === 'summarize' ? SUMMARY_QUESTION : req.question.trim();
    const history = cleanHistory(req.history);
    const messages: Anthropic.Beta.BetaMessageParam[] = [
      ...history.map((t) => ({ role: t.role, content: t.text })),
      { role: 'user', content: buildUserMessage(sources, question) },
    ];

    this.client ??= new Anthropic({ apiKey: key, maxRetries: 2 });
    let cancelled = false;
    try {
      const stream = this.client.beta.messages.stream({
        model: ASSISTANT_MODEL,
        max_tokens: ASSISTANT_MAX_TOKENS,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        // Reading and answering about a page needs little deliberation.
        output_config: { effort: 'low' },
        system: SYSTEM_PROMPT,
        messages,
      });
      this.running.set(requestId, {
        abort: () => {
          cancelled = true;
          stream.abort();
        },
      });
      stream.on('text', (text) => this.send({ requestId, type: 'text', text }));
      const final = await stream.finalMessage();
      if (final.stop_reason === 'refusal') return fail('REFUSED_BY_MODEL');
      this.send({
        requestId,
        type: 'done',
        model: final.model,
        inputTokens: final.usage.input_tokens,
        outputTokens: final.usage.output_tokens,
        truncated: final.stop_reason === 'max_tokens',
      });
    } catch (err) {
      if (cancelled || err instanceof Anthropic.APIUserAbortError) return fail('CANCELLED');
      if (err instanceof Anthropic.AuthenticationError) {
        this.client = null;
        return fail('BAD_KEY');
      }
      if (err instanceof Anthropic.PermissionDeniedError) return fail('BAD_KEY', err.message);
      if (err instanceof Anthropic.RateLimitError) return fail('RATE_LIMITED');
      if (err instanceof Anthropic.APIConnectionError) return fail('NETWORK');
      if (err instanceof Anthropic.APIError) {
        if (err.status === 529) return fail('OVERLOADED');
        return fail('API_ERROR', `${err.status ?? ''} ${shortMessage(err)}`.trim());
      }
      return fail('API_ERROR');
    } finally {
      this.running.delete(requestId);
    }
  }
}

async function readText(wc: WebContents): Promise<string> {
  if (wc.isDestroyed()) return '';
  try {
    const out = (await wc.executeJavaScriptInIsolatedWorld(ISOLATED_WORLD, [
      { code: 'document.body ? document.body.innerText : ""' },
    ])) as unknown;
    return typeof out === 'string' ? out : '';
  } catch {
    return '';
  }
}

function shortMessage(err: InstanceType<typeof Anthropic.APIError>): string {
  const body = err.error as { error?: { message?: unknown } } | undefined;
  const m = body?.error?.message;
  return typeof m === 'string' ? m.slice(0, 200) : '';
}
