import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import Database from 'better-sqlite3';

const appRoot = process.cwd();
const workerMode = process.argv.includes('--worker');

function configure(db) {
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  db.pragma('foreign_keys = ON');
}

if (workerMode) {
  const databasePath = process.env.SMS_CONCURRENCY_DB;
  const organizationId = process.env.SMS_CONCURRENCY_ORG;
  const count = Number(process.env.SMS_CONCURRENCY_COUNT ?? 25);
  if (!databasePath || !organizationId) {
    throw new Error('Worker configuration is incomplete');
  }

  const db = new Database(databasePath, { timeout: 5000 });
  configure(db);
  try {
    const insert = db.prepare(
      'INSERT INTO audit_logs (id, organization_id, action, entity_type, created_at) VALUES (?, ?, ?, ?, ?)',
    );
    for (let index = 0; index < count; index += 1) {
      insert.run(
        crypto.randomUUID(),
        organizationId,
        'concurrency.test',
        'test',
        new Date().toISOString(),
      );
    }
  } finally {
    db.close();
  }
  process.exit(0);
}

async function run() {
  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'sms-concurrency-'));
  const databasePath = path.join(tempDir, 'school.db');
  const migrationRoot = path.join(appRoot, 'prisma', 'migrations');
  const migrationName = fs
    .readdirSync(migrationRoot, { withFileTypes: true })
    .find((entry) => entry.isDirectory() && entry.name.endsWith('_init'))?.name;
  if (!migrationName) {
    throw new Error('Initial migration not found');
  }
  const sql = await fsp.readFile(path.join(migrationRoot, migrationName, 'migration.sql'), 'utf8');

  const setup = new Database(databasePath);
  configure(setup);
  setup.exec(sql);
  setup
    .prepare(
      'INSERT INTO currencies (code, name_en, name_ar, minor_units, updated_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run('USD', 'US Dollar', 'دولار أمريكي', 2, new Date().toISOString());
  const organizationId = crypto.randomUUID();
  setup
    .prepare(
      'INSERT INTO organizations (id, slug, name_en, name_ar, base_currency_code, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .run(
      organizationId,
      `concurrency-${organizationId.slice(0, 8)}`,
      'Test',
      'اختبار',
      'USD',
      new Date().toISOString(),
    );
  setup.close();

  const workers = 4;
  const writesPerWorker = 25;
  const started = Date.now();
  await Promise.all(
    Array.from({ length: workers }, (_, index) => {
      return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [process.argv[1], '--worker'], {
          env: {
            ...process.env,
            SMS_CONCURRENCY_DB: databasePath,
            SMS_CONCURRENCY_ORG: organizationId,
            SMS_CONCURRENCY_COUNT: String(writesPerWorker),
            SMS_CONCURRENCY_WORKER: String(index),
          },
          stdio: 'inherit',
        });
        child.on('exit', (code) => {
          if (code === 0) {
            resolve();
          } else {
            reject(new Error(`Worker ${index} exited with code ${code}`));
          }
        });
        child.on('error', reject);
      });
    }),
  );

  const verify = new Database(databasePath, { readonly: true });
  const count = verify.prepare('SELECT COUNT(*) AS count FROM audit_logs').get().count;
  const integrity = verify.pragma('integrity_check', { simple: true });
  verify.close();
  await fsp.rm(tempDir, { recursive: true, force: true });

  const expected = workers * writesPerWorker;
  if (count !== expected) {
    throw new Error(`Expected ${expected} writes, found ${count}`);
  }
  if (integrity !== 'ok') {
    throw new Error(`Integrity check failed: ${String(integrity)}`);
  }

  console.log(
    `SQLite concurrency check passed: ${count} writes from ${workers} processes in ${Date.now() - started} ms.`,
  );
}

run().catch((error) => {
  console.error(
    `SQLite concurrency check failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
