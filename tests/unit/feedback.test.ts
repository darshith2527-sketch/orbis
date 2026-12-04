import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ISSUES_URL,
  MAX_PROBLEMS,
  PROBLEM_MAX_AGE_MS,
  issueUrl,
  problemKind,
  pruneProblems,
  type Problem,
} from '../../src/shared/feedback';
import { ProblemLog } from '../../src/main/persistence/problems';
import { appMenuTemplate } from '../../src/main/app-menu';

const info = { version: '0.1.0', electron: '45.6.0', chrome: '156.0', os: 'Linux 6.8 (x64)' };
const problem = (at: number, kind: Problem['kind'] = 'page'): Problem => ({
  at,
  kind,
  reason: 'crashed',
  exitCode: 11,
  version: '0.1.0',
});

describe('feedback links', () => {
  it('fills a bug report with the version, system and noted problems', () => {
    const url = new URL(issueUrl('bug', info, [problem(Date.UTC(2026, 11, 4, 9, 30))]));
    expect(`${url.origin}${url.pathname}`).toBe(`${ISSUES_URL}/new`);
    const body = url.searchParams.get('body')!;
    expect(body).toContain('ORBIS 0.1.0');
    expect(body).toContain('Linux 6.8 (x64)');
    expect(body).toContain('2026-12-04 09:30 UTC: A web page stopped (crashed, code 11)');
    expect(url.searchParams.get('labels')).toBe('bug');
  });

  it('leaves the problems out when there are none, and out of feature requests', () => {
    expect(new URL(issueUrl('bug', info)).searchParams.get('body')).not.toContain('Problems');
    const f = new URL(issueUrl('feature', info, [problem(1)]));
    expect(f.searchParams.get('body')).not.toContain('stopped');
    expect(f.searchParams.get('title')).toBe('Idea: ');
  });

  it('keeps the address short enough for GitHub', () => {
    const many = Array.from({ length: 50 }, (_, i) => problem(i + 1));
    expect(issueUrl('bug', info, many).length).toBeLessThan(8000);
  });

  it('keeps recent problems, newest first, within the cap', () => {
    const now = PROBLEM_MAX_AGE_MS * 2;
    const list = [problem(1), ...Array.from({ length: 60 }, (_, i) => problem(now - i * 1000))];
    const kept = pruneProblems(list, now);
    expect(kept).toHaveLength(MAX_PROBLEMS);
    expect(kept[0].at).toBe(now);
    expect(kept.every((p) => now - p.at <= PROBLEM_MAX_AGE_MS)).toBe(true);
  });

  it('names process types', () => {
    expect(problemKind('GPU')).toBe('gpu');
    expect(problemKind('Utility')).toBe('utility');
    expect(problemKind('Zygote')).toBe('other');
  });
});

describe('problem log', () => {
  let dir: string;
  let t = 1_000_000;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'orbis-problems-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('records, reloads and clears, in a private file with no addresses', () => {
    const file = join(dir, 'problems.json');
    const a = new ProblemLog(file, () => t++);
    a.record({ kind: 'gpu', reason: 'crashed', exitCode: 139, version: '0.1.0' });
    const b = new ProblemLog(file, () => t);
    b.load();
    expect(b.list()).toMatchObject([{ kind: 'gpu', reason: 'crashed' }]);
    expect(readFileSync(file, 'utf8')).not.toMatch(/https?:/);
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600);
    b.clear();
    expect(b.list()).toEqual([]);
  });

  it('sets a damaged file aside', () => {
    const file = join(dir, 'problems.json');
    writeFileSync(file, '{bad');
    const log = new ProblemLog(file);
    log.load();
    expect(log.list()).toEqual([]);
  });
});

describe('help menu', () => {
  it('offers problem reports, ideas and the website', () => {
    const calls: string[] = [];
    const t = appMenuTemplate({
      isMac: false,
      isDev: false,
      help: {
        reportProblem: () => calls.push('bug'),
        suggestFeature: () => calls.push('idea'),
        website: () => calls.push('site'),
      },
    });
    const help = t.find((m) => m.role === 'help')!;
    const items = help.submenu as { label?: string; click?: () => void }[];
    expect(items.map((i) => i.label).filter(Boolean)).toEqual([
      'Report a Problem…',
      'Suggest a Feature…',
      'ORBIS Website',
    ]);
    items.forEach((i) => i.click?.());
    expect(calls).toEqual(['bug', 'idea', 'site']);
  });
});
