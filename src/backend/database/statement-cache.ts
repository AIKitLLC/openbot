import type { DatabaseSync, StatementSync } from "node:sqlite";

export const MAX_CACHED_STATEMENTS = 512;

const caches = new WeakMap<DatabaseSync, Map<string, StatementSync>>();

export function cachedStatement(db: DatabaseSync, sql: string): StatementSync {
  let cache = caches.get(db);
  if (!cache) {
    cache = new Map();
    caches.set(db, cache);
  }
  const existing = cache.get(sql);
  if (existing) {
    cache.delete(sql);
    cache.set(sql, existing);
    return existing;
  }
  const statement = db.prepare(sql);
  if (cache.size >= MAX_CACHED_STATEMENTS) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(sql, statement);
  return statement;
}

export function forgetStatements(db: DatabaseSync): void {
  caches.delete(db);
}
