import { drizzle as drizzleBetterSqlite, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { drizzle as drizzleD1 } from 'drizzle-orm/d1';
import type Database from 'better-sqlite3';
import * as schema from './schema.ts';

// Both drizzle-orm/better-sqlite3 and drizzle-orm/d1 share the exact same SQLite query builder API
// when awaited consistently across async handlers. Using a unified typed interface prevents union
// overload collapse in TypeScript while preserving zero-overhead D1 & SQLite execution.
export type AppDatabase = BetterSQLite3Database<typeof schema>;

export function createDbFromSqlite(sqlite: Database.Database): AppDatabase {
  return drizzleBetterSqlite(sqlite, { schema });
}

export function createDbFromD1(d1: D1Database): AppDatabase {
  return drizzleD1(d1, { schema }) as unknown as AppDatabase;
}

export { schema };
