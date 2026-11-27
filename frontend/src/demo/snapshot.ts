/**
 * The memory repository keeps its rows in private fields. TypeScript privacy is compile-time only, so a
 * demo build can read and write those arrays directly — which means the browser runs the real repository
 * with a localStorage-shaped lifetime instead of a hand-written copy of the seed data that would drift.
 *
 * `takeSnapshot` is used twice: by `scripts/make-demo-seed.ts` at build time (so a cold visit costs no
 * bcrypt hashing) and by the shim after every write (so progress survives a reload).
 */
const ROW_FIELDS = [
  "userRows",
  "languageRows",
  "userLanguageRows",
  "courseRows",
  "moduleRows",
  "lessonRows",
  "vocabularyRows",
  "grammarRows",
  "quizRows",
  "questionRows",
  "answerRows",
  "progressRows",
  "attemptRows"
] as const;

export interface Snapshot {
  version: number;
  takenAt: string;
  rows: Record<string, unknown[]>;
}

type RowBag = Record<string, unknown[]>;

export const SNAPSHOT_VERSION = 1;

export function takeSnapshot(repo: unknown): Snapshot {
  const bag = repo as RowBag;
  const rows: Record<string, unknown[]> = {};
  for (const field of ROW_FIELDS) {
    const value = bag[field];
    rows[field] = Array.isArray(value) ? [...value] : [];
  }
  return { version: SNAPSHOT_VERSION, takenAt: new Date().toISOString(), rows };
}

export function applySnapshot(repo: unknown, snapshot: Snapshot): void {
  if (!snapshot || snapshot.version !== SNAPSHOT_VERSION) return;
  const bag = repo as RowBag;
  for (const field of ROW_FIELDS) {
    const rows = snapshot.rows?.[field];
    if (!Array.isArray(rows)) continue;
    const target = bag[field];
    if (!Array.isArray(target)) continue;
    target.length = 0;
    target.push(...rows);
  }
}

/**
 * Tolerant restore for callers holding untrusted data (localStorage, a bundled seed). A snapshot from a
 * different version is ignored rather than half-applied, so an old browser tab cannot corrupt the rows.
 */
export function restoreSnapshot(repo: unknown, snapshot: Partial<Snapshot> | null | undefined): void {
  if (!snapshot || snapshot.version !== SNAPSHOT_VERSION) return;
  applySnapshot(repo, snapshot as Snapshot);
}
