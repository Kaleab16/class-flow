import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';

export function runSqliteMigrations(sqlite: Database.Database, migrationsDir = path.resolve(process.cwd(), 'drizzle')): string[] {
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS __drizzle_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL
    );
  `);

  if (!fs.existsSync(migrationsDir)) {
    return [];
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const appliedRows = sqlite
    .prepare('SELECT filename FROM __drizzle_migrations')
    .all() as Array<{ filename: string }>;
  const appliedSet = new Set(appliedRows.map((r) => r.filename));

  const newlyApplied: string[] = [];

  for (const file of files) {
    if (appliedSet.has(file)) continue;
    const fullPath = path.join(migrationsDir, file);
    const sqlContent = fs.readFileSync(fullPath, 'utf8');
    const applyMigration = sqlite.transaction(() => {
      sqlite.exec(sqlContent);
      sqlite
        .prepare('INSERT INTO __drizzle_migrations (filename, applied_at) VALUES (?, ?)')
        .run(file, new Date().toISOString());
    });
    applyMigration();
    newlyApplied.push(file);
  }

  return newlyApplied;
}
