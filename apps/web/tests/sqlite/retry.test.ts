// @vitest-environment node
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { isSqliteBusyError, withSqliteRetry } from '@/lib/sqlite-retry';

const tempDirectories: string[] = [];

afterEach(async () => {
  for (const directory of tempDirectories.splice(0)) {
    await fsp.rm(directory, { recursive: true, force: true });
  }
});

describe('SQLite busy handling', () => {
  it('recognizes SQLite lock errors', () => {
    expect(isSqliteBusyError({ code: 'SQLITE_BUSY', message: 'database is locked' })).toBe(true);
    expect(isSqliteBusyError({ message: 'SQLITE_LOCKED: database table is locked' })).toBe(true);
    expect(isSqliteBusyError(new Error('constraint failed'))).toBe(false);
  });

  it('retries a real SQLITE_BUSY write until the lock is released', async () => {
    const directory = await fsp.mkdtemp(path.join(os.tmpdir(), 'sms-sqlite-retry-'));
    tempDirectories.push(directory);
    const databasePath = path.join(directory, 'retry.db');

    const setup = new Database(databasePath);
    setup.exec('CREATE TABLE probe (id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
    setup.prepare('INSERT INTO probe (id, value) VALUES (1, ?)').run('initial');
    setup.close();

    const lock = new Database(databasePath, { timeout: 50 });
    lock.exec('BEGIN IMMEDIATE');
    lock.prepare('UPDATE probe SET value = ? WHERE id = 1').run('locked');

    const writer = new Database(databasePath, { timeout: 25 });
    writer.pragma('busy_timeout = 25');
    let attempts = 0;
    const release = setTimeout(() => {
      lock.exec('COMMIT');
    }, 150);

    try {
      const result = await withSqliteRetry(
        () => {
          attempts += 1;
          return Promise.resolve(
            writer.prepare('UPDATE probe SET value = ? WHERE id = 1').run('released'),
          );
        },
        { retries: 20, baseDelayMs: 10 },
      );
      expect(result.changes).toBe(1);
      expect(attempts).toBeGreaterThan(1);
      expect(writer.prepare('SELECT value FROM probe WHERE id = 1').get()).toEqual({
        value: 'released',
      });
    } finally {
      clearTimeout(release);
      writer.close();
      lock.close();
    }
  });
});
