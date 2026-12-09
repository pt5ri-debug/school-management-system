import fs from 'node:fs';
import path from 'node:path';

export function resolveAppRoot(cwd = process.cwd()): string {
  if (fs.existsSync(path.join(cwd, 'prisma', 'schema.prisma'))) {
    return cwd;
  }
  return path.join(cwd, 'apps', 'web');
}

export function resolveDatabasePath(url = process.env.DATABASE_URL, cwd = process.cwd()): string {
  const configured = url ?? 'file:../../SchoolData/database/school.db';
  if (!configured.startsWith('file:')) {
    throw new Error('DATABASE_URL must be a SQLite file: URL');
  }
  const raw = configured.replace(/^file:/, '');
  if (raw === ':memory:') {
    return raw;
  }
  return path.isAbsolute(raw) ? raw : path.resolve(resolveAppRoot(cwd), raw);
}

export function resolveUploadDir(value = process.env.UPLOAD_DIR, cwd = process.cwd()): string {
  const configured = value?.trim() || '../../SchoolData/documents';
  return path.isAbsolute(configured) ? configured : path.resolve(resolveAppRoot(cwd), configured);
}

export function resolveBackupDir(value = process.env.BACKUP_DIR, cwd = process.cwd()): string {
  const configured = value?.trim() || '../../SchoolData/backups';
  return path.isAbsolute(configured) ? configured : path.resolve(resolveAppRoot(cwd), configured);
}

export function resolveLogDir(value = process.env.LOG_DIR, cwd = process.cwd()): string {
  const configured = value?.trim() || '../../SchoolData/logs';
  return path.isAbsolute(configured) ? configured : path.resolve(resolveAppRoot(cwd), configured);
}
