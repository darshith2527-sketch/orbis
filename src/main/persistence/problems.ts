import { existsSync, readFileSync } from 'node:fs';
import { isProblem, pruneProblems, type Problem } from '../../shared/feedback';
import { quarantine, writePrivateFile } from './private-file';

/**
 * Problems noted on this computer: processes that stopped unexpectedly.
 *
 * Kept in `problems.json` so they can be listed in Settings and, if the user
 * chooses, copied into a bug report. Never sent anywhere by ORBIS. Holds no web
 * addresses: only when, which kind of process, and Chromium's reason.
 */
export class ProblemLog {
  private items: Problem[] = [];

  constructor(
    private readonly file: string,
    private readonly now: () => number = Date.now,
  ) {}

  load(): void {
    this.items = [];
    if (!existsSync(this.file)) return;
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8')) as unknown;
      const list = Array.isArray((raw as { problems?: unknown })?.problems)
        ? ((raw as { problems: unknown[] }).problems.filter(isProblem) as Problem[])
        : [];
      this.items = pruneProblems(list, this.now());
    } catch {
      quarantine(this.file, this.now());
    }
  }

  record(p: Omit<Problem, 'at'>): void {
    this.items = pruneProblems([{ ...p, at: this.now() }, ...this.items], this.now());
    this.write();
  }

  list(): Problem[] {
    return [...this.items];
  }

  clear(): void {
    this.items = [];
    this.write();
  }

  private write(): void {
    try {
      writePrivateFile(this.file, JSON.stringify({ version: 1, problems: this.items }));
    } catch {
      // Noting a problem must never cause another one.
    }
  }
}
