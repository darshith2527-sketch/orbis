import { ArrowUp, FileText, Settings2, Sparkles, Square, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  FAILURE_TEXT,
  MAX_QUESTION,
  type AssistantEvent,
  type AssistantSource,
  type AssistantStatus,
  type AssistantTurn,
} from '../../shared/assistant';
import { Button, EmptyState, IconButton } from './ui';

/**
 * The Research Assistant: a side panel for asking about the pages you have open.
 *
 * Nothing is sent until you ask. Each answer lists, beneath it, exactly which
 * pages were sent as its sources, numbered as the answer cites them; choosing
 * one switches to that tab. The conversation lives only in this panel and is
 * gone when ORBIS closes.
 */

interface Exchange {
  id: string;
  question: string;
  answer: string;
  sources: AssistantSource[];
  state: 'running' | 'done' | 'failed';
  error?: string;
  usage?: { input: number; output: number; model: string };
  truncated?: boolean;
}

let seq = 0;

export function ResearchPanel({
  hasPage,
  pageTitle,
  onOpenTab,
  onOpenSettings,
  onClose,
}: {
  hasPage: boolean;
  pageTitle: string | null;
  onOpenTab: (tabId: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [items, setItems] = useState<Exchange[]>([]);
  const [draft, setDraft] = useState('');
  const [others, setOthers] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const running = items.find((i) => i.state === 'running');

  useEffect(() => {
    void window.orbis.assistantStatus().then(setStatus);
    const refresh = () => void window.orbis.assistantStatus().then(setStatus);
    window.addEventListener('focus', refresh);
    window.addEventListener('orbis-assistant-key', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('orbis-assistant-key', refresh);
    };
  }, []);

  useEffect(
    () =>
      window.orbis.onAssistantEvent((e: AssistantEvent) =>
        setItems((list) =>
          list.map((x) => {
            if (x.id !== e.requestId) return x;
            switch (e.type) {
              case 'sources':
                return { ...x, sources: e.sources };
              case 'text':
                return { ...x, answer: x.answer + e.text };
              case 'done':
                return {
                  ...x,
                  state: 'done',
                  truncated: e.truncated,
                  usage: { input: e.inputTokens, output: e.outputTokens, model: e.model },
                };
              case 'error':
                return {
                  ...x,
                  state: 'failed',
                  error: FAILURE_TEXT[e.reason] + (e.message ? ` (${e.message})` : ''),
                };
            }
          }),
        ),
      ),
    [],
  );

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [items]);

  const ask = (kind: 'ask' | 'summarize') => {
    const question = kind === 'summarize' ? '' : draft.trim();
    if (running || (kind === 'ask' && !question)) return;
    const id = `q-${Date.now()}-${++seq}`;
    const history: AssistantTurn[] = items
      .filter((x) => x.state === 'done')
      .flatMap((x) => [
        { role: 'user' as const, text: x.question },
        { role: 'assistant' as const, text: x.answer },
      ]);
    setItems((l) => [
      ...l,
      {
        id,
        question: kind === 'summarize' ? `Summarise “${pageTitle ?? 'this page'}”` : question,
        answer: '',
        sources: [],
        state: 'running',
      },
    ]);
    setDraft('');
    void window.orbis.assistantAsk({
      requestId: id,
      kind,
      question,
      includeOtherTabs: others,
      history,
    });
  };

  const total = items.reduce((n, x) => n + (x.usage ? x.usage.input + x.usage.output : 0), 0);

  return (
    <aside
      aria-label="Research assistant"
      className="flex w-[360px] shrink-0 flex-col border-l border-line-soft bg-surface"
    >
      <header className="flex h-9 shrink-0 items-center gap-2 border-b border-line-soft px-3">
        <Sparkles size={13} className="text-accent-soft" aria-hidden />
        <h2 className="text-micro font-semibold uppercase tracking-[0.1em] text-text-dim">
          Research
        </h2>
        {total > 0 && (
          <span
            className="text-micro tabular-nums text-text-faint"
            title="Tokens used in this panel"
          >
            {total.toLocaleString()} tokens
          </span>
        )}
        <span className="ml-auto flex items-center">
          {items.length > 0 && !running && (
            <Button variant="ghost" size="sm" onClick={() => setItems([])}>
              Clear
            </Button>
          )}
          <IconButton label="Close research assistant" size="sm" onClick={onClose}>
            <X size={14} />
          </IconButton>
        </span>
      </header>

      {status && !status.hasKey ? (
        <EmptyState
          icon={<Sparkles size={22} />}
          title="Add an API key to begin"
          body="The assistant uses Claude through Anthropic's API, with your own key and billed to your account. Nothing is sent until you ask."
          action={
            <Button variant="accent" onClick={onOpenSettings}>
              <Settings2 size={14} aria-hidden />
              Open Settings
            </Button>
          }
        />
      ) : (
        <>
          <div ref={scroller} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3.5 py-3">
            {items.length === 0 && (
              <div className="pt-4 text-center">
                <p className="text-small text-text-dim">
                  Ask about {hasPage ? 'the page you are reading' : 'a page once one is open'}.
                </p>
                <Button
                  className="mt-3"
                  disabled={!hasPage}
                  title={hasPage ? undefined : 'Open a page in this tab first'}
                  onClick={() => ask('summarize')}
                >
                  <FileText size={14} aria-hidden />
                  Summarise this page
                </Button>
              </div>
            )}
            {items.map((x) => (
              <article key={x.id} className="orbis-fade-in">
                <p className="mb-2 ml-6 rounded-panel bg-fill px-3 py-2 text-small text-text ring-1 ring-line-soft">
                  {x.question}
                </p>
                {x.answer && (
                  <div className="space-y-2 text-small leading-relaxed text-text">
                    {renderAnswer(x.answer, x.sources, onOpenTab)}
                  </div>
                )}
                {x.state === 'running' && (
                  <p className="mt-1 text-tiny text-text-faint" aria-live="polite">
                    {x.sources.length === 0 ? 'Reading the page…' : x.answer ? '' : 'Thinking…'}
                  </p>
                )}
                {x.error && <p className="mt-1 text-small text-danger">{x.error}</p>}
                {x.truncated && (
                  <p className="mt-1 text-tiny text-warn">The answer reached its length limit.</p>
                )}
                {x.sources.length > 0 && (
                  <ol className="mt-2.5 space-y-1 border-t border-line-soft pt-2">
                    {x.sources.map((s) => (
                      <li key={s.n}>
                        <button
                          type="button"
                          onClick={() => onOpenTab(s.tabId)}
                          title={`${s.url}\n${s.chars.toLocaleString()} characters sent${s.truncated ? ' (page was longer)' : ''}`}
                          className="flex w-full items-baseline gap-1.5 rounded-control px-1 py-0.5 text-left text-tiny hover:bg-fill-strong/60"
                        >
                          <span className="shrink-0 tabular-nums text-accent-soft">[{s.n}]</span>
                          <span className="min-w-0 truncate text-text-dim">{s.title}</span>
                          <span className="ml-auto shrink-0 truncate text-text-faint">
                            {hostOf(s.url)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
                {x.usage && (
                  <p className="mt-1 text-micro tabular-nums text-text-faint">
                    {x.usage.input.toLocaleString()} in · {x.usage.output.toLocaleString()} out ·{' '}
                    {x.usage.model}
                  </p>
                )}
              </article>
            ))}
          </div>

          <form
            className="shrink-0 border-t border-line-soft p-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              ask('ask');
            }}
          >
            <div className="flex items-end gap-1.5 rounded-panel bg-fill px-2.5 py-1.5 ring-1 ring-line-soft focus-within:ring-accent/60">
              <textarea
                value={draft}
                maxLength={MAX_QUESTION}
                rows={2}
                placeholder={hasPage ? 'Ask about this page…' : 'Open a page to ask about it'}
                disabled={!hasPage}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    ask('ask');
                  }
                }}
                className="min-h-0 flex-1 resize-none bg-transparent text-small text-text outline-none placeholder:text-text-faint"
              />
              {running ? (
                <IconButton
                  label="Stop"
                  size="sm"
                  onClick={() => void window.orbis.assistantCancel(running.id)}
                >
                  <Square size={12} />
                </IconButton>
              ) : (
                <IconButton
                  label="Ask"
                  size="sm"
                  variant="subtle"
                  disabled={!hasPage || !draft.trim()}
                  disabledHint={hasPage ? 'Type a question' : 'Open a page first'}
                  onClick={() => ask('ask')}
                >
                  <ArrowUp size={14} />
                </IconButton>
              )}
            </div>
            <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 px-0.5 text-tiny text-text-dim">
              <input
                type="checkbox"
                checked={others}
                onChange={(e) => setOthers(e.target.checked)}
                className="h-3.5 w-3.5"
              />
              Also read my other tabs in this workspace
            </label>
            <p className="mt-1 px-0.5 text-micro leading-snug text-text-faint">
              Asking sends the text of {others ? 'these pages' : 'this page'} and your question to
              Anthropic. Answers can be wrong; check the sources.
            </p>
          </form>
        </>
      )}
    </aside>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * A small, safe Markdown subset: paragraphs, bullet and numbered lists,
 * **bold**, `code`, and [n] citations, which become links to their source tab.
 * The answer is never inserted as HTML.
 */
function renderAnswer(text: string, sources: AssistantSource[], open: (tabId: string) => void) {
  const blocks = text.split(/\n{2,}/);
  return blocks.map((block, b) => {
    const lines = block.split('\n').filter((l) => l.trim() !== '');
    if (lines.length && lines.every((l) => /^\s*([-*]|\d+\.)\s+/.test(l))) {
      const ordered = /^\s*\d+\./.test(lines[0]);
      const Tag = ordered ? 'ol' : 'ul';
      return (
        <Tag key={b} className={`space-y-1 pl-5 ${ordered ? 'list-decimal' : 'list-disc'}`}>
          {lines.map((l, i) => (
            <li key={i}>{inline(l.replace(/^\s*([-*]|\d+\.)\s+/, ''), sources, open)}</li>
          ))}
        </Tag>
      );
    }
    const heading = /^#{1,6}\s+/.test(block);
    return (
      <p key={b} className={heading ? 'font-semibold' : undefined}>
        {lines.map((l, i) => (
          <Fragment key={i}>
            {i > 0 && <br />}
            {inline(l.replace(/^#{1,6}\s+/, ''), sources, open)}
          </Fragment>
        ))}
      </p>
    );
  });
}

function inline(text: string, sources: AssistantSource[], open: (tabId: string) => void) {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[\d+\])/g;
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**')) out.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('`'))
      out.push(
        <code key={k++} className="rounded bg-fill-strong px-1 text-tiny">
          {t.slice(1, -1)}
        </code>,
      );
    else {
      const n = Number(t.slice(1, -1));
      const s = sources.find((x) => x.n === n);
      out.push(
        s ? (
          <button
            key={k++}
            type="button"
            onClick={() => open(s.tabId)}
            title={`${s.title}\n${s.url}`}
            className="mx-px rounded px-0.5 align-baseline text-tiny text-accent-soft hover:bg-accent/15"
          >
            [{n}]
          </button>
        ) : (
          t
        ),
      );
    }
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
