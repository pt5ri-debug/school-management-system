// @vitest-environment node
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveDatabasePath, resolveUploadDir } from '@/lib/paths';

describe('local path resolution', () => {
  it('resolves relative SQLite and upload paths from apps/web', () => {
    const appRoot = process.cwd();
    expect(resolveDatabasePath('file:./data/school.db', appRoot)).toBe(
      path.join(appRoot, 'data', 'school.db'),
    );
    expect(resolveUploadDir('data/uploads', appRoot)).toBe(path.join(appRoot, 'data', 'uploads'));
  });

  it('uses the SchoolData layout by default', () => {
    const appRoot = process.cwd();
    const previousDatabaseUrl = process.env.DATABASE_URL;
    const previousUploadDir = process.env.UPLOAD_DIR;
    delete process.env.DATABASE_URL;
    delete process.env.UPLOAD_DIR;
    try {
      expect(resolveDatabasePath(undefined, appRoot)).toBe(
        path.resolve(appRoot, '../../SchoolData/database/school.db'),
      );
      expect(resolveUploadDir(undefined, appRoot)).toBe(
        path.resolve(appRoot, '../../SchoolData/documents'),
      );
    } finally {
      if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousDatabaseUrl;
      if (previousUploadDir === undefined) delete process.env.UPLOAD_DIR;
      else process.env.UPLOAD_DIR = previousUploadDir;
    }
  });

  it('rejects non-SQLite database URLs', () => {
    expect(() =>
      resolveDatabasePath('postgresql://user:pass@localhost:5432/school', process.cwd()),
    ).toThrow('SQLite file: URL');
  });
});
