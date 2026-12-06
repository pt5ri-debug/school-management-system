// @vitest-environment node
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyAllMigrations } from './apply-migrations';

let tempDir: string;
let databasePath: string;
let uploadDir: string;
let backupDir: string;
let previousEnv: NodeJS.ProcessEnv;

beforeEach(async () => {
  previousEnv = { ...process.env };
  tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'sms-restore-'));
  databasePath = path.join(tempDir, 'database', 'school.db');
  uploadDir = path.join(tempDir, 'documents');
  backupDir = path.join(tempDir, 'backups');
  await fsp.mkdir(path.dirname(databasePath), { recursive: true });
  applyAllMigrations(databasePath);
  process.env.DATABASE_URL = `file:${databasePath}`;
  process.env.UPLOAD_DIR = uploadDir;
  process.env.BACKUP_DIR = backupDir;

  const db = new Database(databasePath);
  const now = '2026-12-06T00:00:00.000Z';
  db.prepare(
    `INSERT INTO currencies (code,name_en,name_ar,minor_units,updated_at) VALUES ('USD','US Dollar','دولار',2,?)`,
  ).run(now);
  db.prepare(
    `INSERT INTO organizations (id,slug,name_en,name_ar,base_currency_code,updated_at) VALUES ('org-restore','org-restore','Original Name','مؤسسة','USD',?)`,
  ).run(now);
  db.prepare(
    `INSERT INTO branches (id,organization_id,code,name_en,name_ar,updated_at) VALUES ('br-restore','org-restore','MAIN','Main','رئيسي',?)`,
  ).run(now);
  db.close();

  await fsp.mkdir(path.join(uploadDir, 'org-restore'), { recursive: true });
  await fsp.writeFile(path.join(uploadDir, 'org-restore', 'note.txt'), 'restore test');
});

afterEach(async () => {
  process.env = previousEnv;
  if (tempDir) await fsp.rm(tempDir, { recursive: true, force: true });
});

function runScript(script: string, args: string[]) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: process.cwd(),
    env: process.env,
    encoding: 'utf8',
  });
}

function backupDirectory(): string {
  const entries = fs
    .readdirSync(backupDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const name = entries[0];
  if (!name) throw new Error('Backup was not created');
  return path.join(backupDir, name);
}

describe('backup and restore', () => {
  it('refuses restore without explicit confirmation', () => {
    const backup = runScript('scripts/backup.mjs', []);
    expect(backup.status).toBe(0);
    const directory = backupDirectory();

    const result = runScript('scripts/restore.mjs', ['--backup', directory]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('--confirm RESTORE');

    const db = new Database(databasePath);
    const row = db.prepare(`SELECT name_en FROM organizations WHERE id = 'org-restore'`).get() as {
      name_en: string;
    };
    expect(row.name_en).toBe('Original Name');
    db.close();
  });

  it('creates a safety backup and restores the verified database and uploads', async () => {
    const backup = runScript('scripts/backup.mjs', []);
    expect(backup.status).toBe(0);
    const directory = backupDirectory();

    const db = new Database(databasePath);
    db.prepare(`UPDATE organizations SET name_en = 'Mutated' WHERE id = 'org-restore'`).run();
    db.close();
    await fsp.writeFile(path.join(uploadDir, 'org-restore', 'note.txt'), 'mutated');

    const result = runScript('scripts/restore.mjs', [
      '--backup',
      directory,
      '--confirm',
      'RESTORE',
    ]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Restore completed');
    expect(result.stdout).toContain('Safety backup: Backup created:');

    const restored = new Database(databasePath, { readonly: true });
    const row = restored
      .prepare(`SELECT name_en FROM organizations WHERE id = 'org-restore'`)
      .get() as { name_en: string };
    expect(row.name_en).toBe('Original Name');
    expect(restored.pragma('integrity_check', { simple: true })).toBe('ok');
    expect(restored.pragma('foreign_key_check')).toEqual([]);
    restored.close();

    expect(await fsp.readFile(path.join(uploadDir, 'org-restore', 'note.txt'), 'utf8')).toBe(
      'restore test',
    );
    const backups = fs
      .readdirSync(backupDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory());
    expect(backups.length).toBeGreaterThanOrEqual(2);
  });
});
