// @vitest-environment node
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { migrationDirectories } from './apply-migrations';

const tempDirectories: string[] = [];

afterEach(async () => {
  for (const directory of tempDirectories.splice(0)) {
    await fsp.rm(directory, { recursive: true, force: true });
  }
});

function migrationSql(name: string): string {
  return fs.readFileSync(
    path.join(process.cwd(), 'prisma', 'migrations', name, 'migration.sql'),
    'utf8',
  );
}

describe('migration safety', () => {
  it('preserves existing rows while applying all later migrations', async () => {
    const directory = await fsp.mkdtemp(path.join(os.tmpdir(), 'sms-migration-safety-'));
    tempDirectories.push(directory);
    const databasePath = path.join(directory, 'school.db');
    const migrations = migrationDirectories();
    expect(migrations.length).toBeGreaterThanOrEqual(2);
    const [initial, ...later] = migrations;
    if (!initial) throw new Error('Initial migration missing');

    const db = new Database(databasePath);
    db.pragma('foreign_keys = ON');
    db.exec(migrationSql(initial));

    const now = '2026-12-06T00:00:00.000Z';
    db.prepare(
      `INSERT INTO currencies (code,name_en,name_ar,minor_units,updated_at) VALUES ('USD','US Dollar','دولار',2,?)`,
    ).run(now);
    db.prepare(
      `INSERT INTO organizations (id,slug,name_en,name_ar,base_currency_code,updated_at) VALUES ('org-1','org-1','Org','مؤسسة','USD',?)`,
    ).run(now);
    db.prepare(
      `INSERT INTO branches (id,organization_id,code,name_en,name_ar,updated_at) VALUES ('br-1','org-1','MAIN','Main','رئيسي',?)`,
    ).run(now);
    db.prepare(
      `INSERT INTO academic_years (id,organization_id,name,starts_on,ends_on,is_active,updated_at) VALUES ('year-1','org-1','2026','2026-08-01T00:00:00.000Z','2027-06-30T00:00:00.000Z',1,?)`,
    ).run(now);
    db.prepare(
      `INSERT INTO attachments (id,organization_id,branch_id,original_name,stored_name,mime_type,size_bytes,sha256,storage_path) VALUES ('att-1','org-1','br-1','a.txt','a.txt','text/plain',1,'abc','org-1/a.txt')`,
    ).run();
    db.prepare(
      `INSERT INTO audit_logs (id,organization_id,branch_id,action,entity_type,entity_id) VALUES ('aud-1','org-1','br-1','created','attachment','att-1')`,
    ).run();

    for (const migration of later) {
      db.exec(migrationSql(migration));
    }

    for (const [table, id] of [
      ['organizations', 'org-1'],
      ['branches', 'br-1'],
      ['academic_years', 'year-1'],
      ['attachments', 'att-1'],
      ['audit_logs', 'aud-1'],
    ] as const) {
      const row = db.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE id = ?`).get(id) as {
        count: number;
      };
      expect(row.count).toBe(1);
    }
    expect(db.pragma('foreign_key_check')).toEqual([]);
    expect(db.pragma('integrity_check', { simple: true })).toBe('ok');
    db.close();
  }, 60_000);
});
