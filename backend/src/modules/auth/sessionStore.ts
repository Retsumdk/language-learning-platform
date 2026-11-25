import { randomBytes } from "node:crypto";

export interface SessionRecord {
  id: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
}

/**
 * Server-side session storage. The cookie only ever carries an opaque id, so a
 * client cannot forge a user by editing it, and logout is a server-side delete.
 */
export interface SessionStore {
  create(userId: string): SessionRecord;
  get(id: string): SessionRecord | null;
  destroy(id: string): void;
  destroyForUser(userId: string, exceptId?: string): void;
  size(): number;
}

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface MemorySessionStoreOptions {
  ttlMs?: number;
  /** Injectable so tests can advance time instead of sleeping. */
  now?: () => number;
}

export class MemorySessionStore implements SessionStore {
  private readonly rows = new Map<string, SessionRecord>();
  private readonly ttlMs: number;
  private readonly now: () => number;

  constructor(options: MemorySessionStoreOptions = {}) {
    this.ttlMs = options.ttlMs ?? SESSION_TTL_MS;
    this.now = options.now ?? (() => Date.now());
  }

  create(userId: string): SessionRecord {
    const t = this.now();
    const row: SessionRecord = {
      id: randomBytes(32).toString("hex"),
      userId,
      createdAt: t,
      expiresAt: t + this.ttlMs
    };
    this.rows.set(row.id, row);
    return { ...row };
  }

  get(id: string): SessionRecord | null {
    const row = this.rows.get(id);
    if (!row) return null;
    if (row.expiresAt <= this.now()) {
      this.rows.delete(id);
      return null;
    }
    return { ...row };
  }

  destroy(id: string): void {
    this.rows.delete(id);
  }

  /** Used after a password change so every other device is signed out. */
  destroyForUser(userId: string, exceptId?: string): void {
    for (const [id, row] of this.rows) {
      if (row.userId === userId && id !== exceptId) this.rows.delete(id);
    }
  }

  size(): number {
    for (const [id, row] of this.rows) if (row.expiresAt <= this.now()) this.rows.delete(id);
    return this.rows.size;
  }
}
