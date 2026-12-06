import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export function migrationDirectories(): string[] {
  const migrationRoot = path.join(process.cwd(), 'prisma', 'migrations');
  return fs
    .readdirSync(migrationRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

export function applyAllMigrations(databasePath: string): void {
  const migrationRoot = path.join(process.cwd(), 'prisma', 'migrations');
  const db = new Database(databasePath);
  db.pragma('foreign_keys = ON');
  try {
    for (const name of migrationDirectories()) {
      const sql = fs.readFileSync(path.join(migrationRoot, name, 'migration.sql'), 'utf8');
      db.exec(sql);
    }
  } finally {
    db.close();
  }
}
