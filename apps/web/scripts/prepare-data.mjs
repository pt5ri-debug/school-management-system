import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const appRoot = process.cwd();
dotenv.config({ path: path.resolve(appRoot, '../../.env') });
dotenv.config({ path: path.resolve(appRoot, '.env') });

function resolveFromAppRoot(value, base) {
  return path.isAbsolute(value) ? value : path.resolve(appRoot, base, value);
}

const databaseUrl = process.env.DATABASE_URL ?? 'file:../../SchoolData/database/school.db';
if (!databaseUrl.startsWith('file:')) {
  throw new Error('DATABASE_URL must be a SQLite file: URL');
}
const databasePath = databaseUrl.replace(/^file:/, '');
if (databasePath !== ':memory:') {
  const absoluteDatabasePath = resolveFromAppRoot(databasePath, '.');
  fs.mkdirSync(path.dirname(absoluteDatabasePath), { recursive: true });
}

for (const [key, fallback] of [
  ['UPLOAD_DIR', '../../SchoolData/documents'],
  ['BACKUP_DIR', '../../SchoolData/backups'],
  ['LOG_DIR', '../../SchoolData/logs'],
]) {
  const configured = process.env[key]?.trim() || fallback;
  fs.mkdirSync(resolveFromAppRoot(configured, '.'), { recursive: true });
}
