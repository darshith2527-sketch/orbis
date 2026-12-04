/**
 * Feedback and problem reports, without telemetry.
 *
 * ORBIS sends nothing to its developers by itself. When something goes wrong
 * it notes the fact on this computer only: which kind of process stopped and
 * why, never a web address. "Report a problem" opens a new GitHub issue in the
 * user's own browser, filled in with the ORBIS version, the system and those
 * notes; the user reads it, edits it and decides whether to submit it.
 */

/** Where issues for ORBIS are filed: the public releases repository. */
export const ISSUES_URL = 'https://github.com/darshith2527-sketch/orbis-releases/issues';
export const WEBSITE_URL = 'https://darshith2527-sketch.github.io/orbis-releases/';

/** Problems kept: the most recent, and none older than this. */
export const MAX_PROBLEMS = 50;
export const PROBLEM_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

export type ProblemKind = 'page' | 'interface' | 'gpu' | 'utility' | 'other';

export interface Problem {
  at: number;
  kind: ProblemKind;
  /** Chromium's reason: 'crashed', 'oom', 'killed', 'launch-failed', … */
  reason: string;
  exitCode?: number;
  /** The ORBIS version it happened in. */
  version: string;
}

export interface AppInfo {
  version: string;
  electron: string;
  chrome: string;
  /** "macOS 15.2 (arm64)", "Windows 10.0.26100 (x64)", "Linux 6.8.0 (x64)" */
  os: string;
}

export const PROBLEM_LABEL: Record<ProblemKind, string> = {
  page: 'A web page stopped',
  interface: 'The ORBIS window stopped',
  gpu: 'The graphics process stopped',
  utility: 'A helper process stopped',
  other: 'A process stopped',
};

/** GitHub refuses very long addresses; the body is cut well below that. */
const MAX_BODY = 5000;

/** The address of a new, pre-filled issue: a bug report or a feature request. */
export function issueUrl(kind: 'bug' | 'feature', info: AppInfo, problems: Problem[] = []): string {
  const system = [
    `- ORBIS ${info.version}`,
    `- ${info.os}`,
    `- Electron ${info.electron}, Chromium ${info.chrome}`,
  ].join('\n');
  let body: string;
  let title: string;
  if (kind === 'bug') {
    title = '';
    const recent = problems
      .slice(0, 10)
      .map(
        (p) =>
          `- ${new Date(p.at).toISOString().slice(0, 16).replace('T', ' ')} UTC: ${PROBLEM_LABEL[p.kind]} (${p.reason}${p.exitCode !== undefined ? `, code ${p.exitCode}` : ''}), ORBIS ${p.version}`,
      )
      .join('\n');
    body = [
      '**What happened?**',
      '',
      '',
      '**What did you expect to happen?**',
      '',
      '',
      '**Steps to make it happen again**',
      '1. ',
      '',
      '**System** (filled in by ORBIS)',
      system,
      ...(recent
        ? ['', '**Problems ORBIS noted on this computer** (no web addresses are recorded)', recent]
        : []),
      '',
      '_Please remove anything you would rather not share before submitting._',
    ].join('\n');
  } else {
    title = 'Idea: ';
    body = [
      '**What would you like ORBIS to do?**',
      '',
      '',
      '**Why would it help you?**',
      '',
      '',
      '**System** (filled in by ORBIS)',
      system,
    ].join('\n');
  }
  const params = new URLSearchParams({
    title,
    body: body.slice(0, MAX_BODY),
    labels: kind === 'bug' ? 'bug' : 'enhancement',
  });
  return `${ISSUES_URL}/new?${params.toString()}`;
}

/** The newest problems first, within the cap and the age limit. */
export function pruneProblems(list: Problem[], now: number): Problem[] {
  return list
    .filter((p) => now - p.at <= PROBLEM_MAX_AGE_MS && p.at <= now + 60_000)
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_PROBLEMS);
}

export function isProblem(v: unknown): v is Problem {
  if (typeof v !== 'object' || v === null) return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.at === 'number' &&
    typeof p.reason === 'string' &&
    typeof p.version === 'string' &&
    typeof p.kind === 'string' &&
    p.kind in PROBLEM_LABEL &&
    (p.exitCode === undefined || typeof p.exitCode === 'number')
  );
}

/** Chromium's process type, as a problem kind. */
export function problemKind(processType: string): ProblemKind {
  if (processType === 'GPU') return 'gpu';
  if (processType === 'Utility') return 'utility';
  return 'other';
}
