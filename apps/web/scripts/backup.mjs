import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import Database from 'better-sqlite3';
import dotenv from 'dotenv';

const appRoot = process.cwd();
dotenv.config({ path: path.resolve(appRoot, '../../.env'), quiet: true });
dotenv.config({ path: path.resolve(appRoot, '.env'), quiet: true });

const databaseUrl = process.env.DATABASE_URL ?? 'file:../../SchoolData/database/school.db';
if (!databaseUrl.startsWith('file:')) {
  throw new Error('DATABASE_URL must be a SQLite file: URL');
}
const rawDatabasePath = databaseUrl.replace(/^file:/, '');
const databasePath = path.isAbsolute(rawDatabasePath)
  ? rawDatabasePath
  : path.resolve(appRoot, rawDatabasePath);
const uploadDir = path.resolve(
  appRoot,
  process.env.UPLOAD_DIR?.trim() || '../../SchoolData/documents',
);
const backupDir = path.resolve(
  appRoot,
  process.env.BACKUP_DIR?.trim() || '../../SchoolData/backups',
);
const retentionDays = Number(process.env.BACKUP_RETENTION_DAYS ?? 14);
const statusFile = path.join(backupDir, 'status.json');

async function writeBackupStatus(patch) {
  await fsp.mkdir(backupDir, { recursive: true });
  let current = {};
  try {
    current = JSON.parse(await fsp.readFile(statusFile, 'utf8'));
  } catch {
    current = {};
  }
  const next = { ...current, ...patch };
  await fsp.writeFile(statusFile, `${JSON.stringify(next, null, 2)}\n`);
}

function safeFailureMessage(error) {
  const message = error instanceof Error ? error.message : 'Unknown backup failure';
  return message
    .replace(/[A-Za-z]:\\[^\s,;]+/g, '[path]')
    .replace(/\/(?:[A-Za-z0-9._-]+\/){2,}[A-Za-z0-9._-]+/g, '[path]')
    .slice(0, 1000);
}

const timestamp = new Date()
  .toISOString()
  .replace(/[-:]/g, '')
  .replace(/\..+$/, '')
  .replace('T', '-');

async function sha256(filePath) {
  const hash = crypto.createHash('sha256');
  const stream = fs.createReadStream(filePath);
  for await (const chunk of stream) {
    hash.update(chunk);
  }
  return hash.digest('hex');
}

async function directoryStats(directory) {
  if (!fs.existsSync(directory)) {
    return { files: 0, bytes: 0 };
  }
  let files = 0;
  let bytes = 0;
  for (const entry of await fsp.readdir(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      const nested = await directoryStats(fullPath);
      files += nested.files;
      bytes += nested.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += (await fsp.stat(fullPath)).size;
    }
  }
  return { files, bytes };
}

function verifyDatabase(filePath) {
  const db = new Database(filePath, { readonly: true, fileMustExist: true });
  try {
    db.pragma('foreign_keys = ON');
    const result = db.pragma('integrity_check', { simple: true });
    if (result !== 'ok') {
      throw new Error(`SQLite integrity_check failed: ${String(result)}`);
    }
    const violations = db.pragma('foreign_key_check');
    if (violations.length > 0) {
      throw new Error(`SQLite foreign_key_check found ${violations.length} violation(s)`);
    }
  } finally {
    db.close();
  }
}

async function verifyBackup(directory) {
  const manifestPath = path.join(directory, 'manifest.json');
  const manifest = JSON.parse(await fsp.readFile(manifestPath, 'utf8'));
  const backupDatabase = path.join(directory, 'school.db');
  verifyDatabase(backupDatabase);

  const actualHash = await sha256(backupDatabase);
  if (actualHash !== manifest.databaseSha256) {
    throw new Error('Backup database hash does not match manifest');
  }

  const uploads = path.join(directory, 'uploads');
  const stats = await directoryStats(uploads);
  if (stats.files !== manifest.uploadFiles || stats.bytes !== manifest.uploadBytes) {
    throw new Error('Backup upload file counts do not match manifest');
  }

  return manifest;
}

function checkpointBackup(filePath) {
  const db = new Database(filePath);
  try {
    db.pragma('wal_checkpoint(TRUNCATE)');
    db.pragma('journal_mode = DELETE');
  } finally {
    db.close();
  }
  for (const suffix of ['-wal', '-shm']) {
    fs.rmSync(`${filePath}${suffix}`, { force: true });
  }
}

async function createBackup() {
  const startedAt = new Date();
  await writeBackupStatus({ lastStartedAt: startedAt.toISOString() });
  if (!fs.existsSync(databasePath)) {
    throw new Error(`Database not found: ${databasePath}`);
  }

  const destinationBase = path.join(backupDir, timestamp);
  let destination = destinationBase;
  let suffix = 0;
  while (fs.existsSync(destination)) {
    suffix += 1;
    destination = `${destinationBase}-${suffix}`;
  }
  await fsp.mkdir(destination, { recursive: true });

  const source = new Database(databasePath, { fileMustExist: true });
  try {
    await source.backup(path.join(destination, 'school.db'));
  } finally {
    source.close();
  }

  const backupDatabasePath = path.join(destination, 'school.db');
  checkpointBackup(backupDatabasePath);

  if (fs.existsSync(uploadDir)) {
    await fsp.cp(uploadDir, path.join(destination, 'uploads'), { recursive: true });
  }

  const databaseStats = await fsp.stat(backupDatabasePath);
  const uploadStats = await directoryStats(path.join(destination, 'uploads'));
  const manifest = {
    formatVersion: 1,
    createdAt: new Date().toISOString(),
    databaseFile: 'school.db',
    databaseBytes: databaseStats.size,
    databaseSha256: await sha256(backupDatabasePath),
    uploadFiles: uploadStats.files,
    uploadBytes: uploadStats.bytes,
    retentionDays,
  };
  await fsp.writeFile(
    path.join(destination, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );

  verifyDatabase(backupDatabasePath);
  await verifyBackup(destination);
  await pruneOldBackups();
  await writeBackupStatus({
    lastCompletedAt: new Date().toISOString(),
    lastSuccessBackupId: path.basename(destination),
    lastFailureMessage: null,
    durationMs: Date.now() - startedAt.getTime(),
  });
  return { destination, manifest };
}

async function pruneOldBackups() {
  if (!fs.existsSync(backupDir)) {
    return;
  }
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  for (const entry of await fsp.readdir(backupDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^\d{8}-\d{6}(?:-\d+)?$/.test(entry.name)) {
      continue;
    }
    const match = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/.exec(entry.name);
    if (!match) {
      continue;
    }
    const created = Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
      Number(match[6]),
    );
    if (created < cutoff) {
      await fsp.rm(path.join(backupDir, entry.name), { recursive: true, force: true });
    }
  }
}

async function latestBackup() {
  if (!fs.existsSync(backupDir)) {
    throw new Error('No backups directory exists');
  }
  const entries = (await fsp.readdir(backupDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && /^\d{8}-\d{6}(?:-\d+)?$/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .reverse();
  if (entries.length === 0) {
    throw new Error('No backups found');
  }
  return path.join(backupDir, entries[0]);
}

async function main() {
  const verifyIndex = process.argv.indexOf('--verify');
  if (verifyIndex !== -1) {
    const requested = process.argv[verifyIndex + 1];
    let directory = requested ? path.resolve(appRoot, requested) : await latestBackup();
    if (requested && !fs.existsSync(path.join(directory, 'manifest.json'))) {
      const fromRepositoryRoot = path.resolve(appRoot, '../..', requested);
      if (fs.existsSync(path.join(fromRepositoryRoot, 'manifest.json'))) {
        directory = fromRepositoryRoot;
      }
    }
    const manifest = await verifyBackup(directory);
    await writeBackupStatus({
      lastVerifiedAt: new Date().toISOString(),
      lastVerificationStatus: 'HEALTHY',
      lastVerificationMessage: 'Backup verified',
    });
    console.log(`Backup verified: ${directory}`);
    console.log(`Created: ${manifest.createdAt}`);
    console.log(`Database SHA-256: ${manifest.databaseSha256}`);
    return;
  }

  const { destination, manifest } = await createBackup();
  console.log(`Backup created: ${destination}`);
  console.log(`Database: ${manifest.databaseBytes} bytes, SHA-256 ${manifest.databaseSha256}`);
  console.log(`Uploads: ${manifest.uploadFiles} files, ${manifest.uploadBytes} bytes`);
}

main().catch(async (error) => {
  await writeBackupStatus({
    lastFailedAt: new Date().toISOString(),
    lastFailureMessage: safeFailureMessage(error),
  }).catch(() => undefined);
  console.error(`Backup failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exitCode = 1;
});
