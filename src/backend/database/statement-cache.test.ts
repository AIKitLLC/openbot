import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { cachedStatement, forgetStatements, MAX_CACHED_STATEMENTS } from "./statement-cache";

const databases: DatabaseSync[] = [];

function memoryDatabase(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  return db;
}

afterEach(() => {
  for (const db of databases.splice(0)) {
    forgetStatements(db);
    db.close();
  }
});

describe("statement-cache", () => {
  it("reuses the same StatementSync instance on cache hits", () => {
    const db = memoryDatabase();
    const sql = "SELECT 1 AS value";
    const first = cachedStatement(db, sql);
    const second = cachedStatement(db, sql);
    expect(second).toBe(first);
    expect(second.get()).toEqual({ value: 1 });
  });

  it("promotes a hit entry to most recently used and evicts the least recently used entry at the cap", () => {
    const db = memoryDatabase();
    const firstSql = "SELECT 0 AS value";
    const secondSql = "SELECT 1 AS value";
    const first = cachedStatement(db, firstSql);
    const second = cachedStatement(db, secondSql);
    for (let index = 2; index < MAX_CACHED_STATEMENTS; index += 1) {
      cachedStatement(db, `SELECT ${index} AS value`);
    }

    expect(cachedStatement(db, firstSql)).toBe(first);
    cachedStatement(db, `SELECT ${MAX_CACHED_STATEMENTS} AS value`);

    expect(cachedStatement(db, firstSql)).toBe(first);
    expect(cachedStatement(db, secondSql)).not.toBe(second);
  });

  it("does not evict a cached entry when prepare fails on a full cache", () => {
    const db = memoryDatabase();
    const oldestSql = "SELECT 0 AS value";
    const oldest = cachedStatement(db, oldestSql);
    for (let index = 1; index < MAX_CACHED_STATEMENTS; index += 1) {
      cachedStatement(db, `SELECT ${index} AS value`);
    }

    expect(() => cachedStatement(db, "SELECT FROM")).toThrow();
    expect(cachedStatement(db, oldestSql)).toBe(oldest);
  });

  it("clears only the targeted database cache when forgetStatements is called", () => {
    const firstDb = memoryDatabase();
    const secondDb = memoryDatabase();
    const sql = "SELECT 1 AS value";
    const firstStatement = cachedStatement(firstDb, sql);
    const secondStatement = cachedStatement(secondDb, sql);

    forgetStatements(firstDb);

    expect(cachedStatement(firstDb, sql)).not.toBe(firstStatement);
    expect(cachedStatement(secondDb, sql)).toBe(secondStatement);
  });
});
