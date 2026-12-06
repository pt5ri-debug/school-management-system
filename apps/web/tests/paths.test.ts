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

  it('rejects non-SQLite database URLs', () => {
    expect(() =>
      resolveDatabasePath('postgresql://user:pass@localhost:5432/school', process.cwd()),
    ).toThrow('SQLite file: URL');
  });
});
