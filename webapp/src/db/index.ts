import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_SQL } from './schema';
import { seedIfEmpty } from './seed';

/**
 * Thin data-access layer over Node's built-in SQLite driver.
 *
 * Deliberately small: the MVP needs a durable store, not an ORM. `prisma/schema.prisma`
 * documents the production PostgreSQL model that this schema mirrors one-to-one.
 *
 * Schema creation and demo seeding are synchronous on purpose: an async bootstrap would
 * let the first query of a cold process run before the tables were populated.
 */

export type SqlValue = string | number | Uint8Array | null;

export function databasePath(): string {
  const configured = process.env.DATABASE_PATH;
  const resolved =
    configured && configured.length > 0 ? configured : path.join(process.cwd(), 'data', 'sapiens-mvp.db');
  return path.isAbsolute(resolved) ? resolved : path.join(process.cwd(), resolved);
}

type Cache = { db?: DatabaseSync; bootstrapped?: boolean };

const cache = globalThis as typeof globalThis & { __sapiensDb?: Cache };

function cacheStore(): Cache {
  if (!cache.__sapiensDb) cache.__sapiensDb = {};
  return cache.__sapiensDb;
}

function open(): DatabaseSync {
  const store = cacheStore();
  if (!store.db) {
    const file = databasePath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const db = new DatabaseSync(file);
    db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA foreign_keys = ON');
    db.exec('PRAGMA busy_timeout = 5000');
    store.db = db;
  }
  return store.db;
}

/** Open the database, apply DDL and seed demo data once per process. */
export function ensureDatabase(): DatabaseSync {
  const db = open();
  const store = cacheStore();
  if (!store.bootstrapped) {
    db.exec(SCHEMA_SQL);
    seedIfEmpty(db);
    store.bootstrapped = true;
  }
  return db;
}

export function getDb(): DatabaseSync {
  return ensureDatabase();
}

export function all<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T[] {
  return ensureDatabase().prepare(sql).all(...params) as T[];
}

export function get<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T | undefined {
  const row = ensureDatabase().prepare(sql).get(...params);
  return row ? (row as T) : undefined;
}

export function run(sql: string, params: SqlValue[] = []): void {
  ensureDatabase().prepare(sql).run(...params);
}

export function insert(sql: string, params: SqlValue[] = []): number {
  const result = ensureDatabase().prepare(sql).run(...params) as {
    lastInsertRowid: number | bigint;
  };
  return Number(result.lastInsertRowid);
}

/** Row-count wrapper so callers can detect a lost update / unauthorized target. */
export function update(sql: string, params: SqlValue[] = []): number {
  const result = ensureDatabase().prepare(sql).run(...params) as { changes: number | bigint };
  return Number(result.changes);
}

export function transaction<T>(fn: () => T): T {
  const db = ensureDatabase();
  if (db.isTransaction) return fn();
  db.exec('BEGIN');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (error) {
    try {
      if (db.isTransaction) db.exec('ROLLBACK');
    } catch {
      /* an already-rolled-back transaction is not actionable */
    }
    throw error;
  }
}

export { nowIso, bool } from '../lib/utils';
