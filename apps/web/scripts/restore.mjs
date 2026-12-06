import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import Database from 'better-sqlite3';
import dotenv from 'dotenv';

const appRoot = process.cwd();
dotenv.config({ path: path.resolve(appRoot, '../../.env'), quiet: true });
dotenv.config({ path: path.resolve(appRoot, '.env'), quiet: true });

const repositoryRoot = path.resolve(appRoot, '../..');
const pidFile = path.join(repositoryRoot, '.run', 'server.pid');

function fail(message) {
  console.error(`Restore failed: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const options = { backup: undefined, confirm: undefined };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--backup') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) fail('--backup requires a folder path');
      options.backup = value;
      index += 1;
    } else if (argument.startsWith('--backup=')) {
      options.backup = argument.slice('--backup='.length);
    } else if (argument === '--confirm') {
      const value = argv[index + 1];
      if (!value) fail('--confirm requires the value RESTORE');
      options.confirm = value;
      index += 1;
    } else if (argument.startsWith('--confirm=')) {
      options.confirm = argument.slice('--confirm='.length);
    } else {
      fail(`Unknown argument: ${argument}`);
    }
  }
  return options;
}

function databaseConfig() {
  const databaseUrl = process.env.DATABASE_URL ?? 'file:../../SchoolData/database/school.db';
  if (!databaseUrl.startsWith('file:')) {
    fail('DATABASE_URL must be a SQLite file: URL');
  }
  const rawDatabasePath = databaseUrl.replace(/^file:/, '');
  return {
    databasePath: path.isAbsolute(rawDatabasePath)
      ? rawDatabasePath
      : path.resolve(appRoot, rawDatabasePath),
    uploadDir: path.resolve(
      appRoot,
      process.env.UPLOAD_DIR?.trim() || '../../SchoolData/documents',
    ),
    backupDir: path.resolve(appRoot, process.env.BACKUP_DIR?.trim() || '../../SchoolData/backups'),
  };
}

const { databasePath, uploadDir, backupDir } = databaseConfig();

async function sha256(filePath) {
  const hash = crypto.createHash('sha256');
  const stream = fs.createReadStream(filePath);
  for await (const chunk of stream) hash.update(chunk);
  return hash.digest('hex');
}

async function directoryStats(directory) {
  if (!fs.existsSync(directory)) return { files: 0, bytes: 0 };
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
    const integrity = db.pragma('integrity_check', { simple: true });
    if (integrity !== 'ok') {
      throw new Error(`SQLite integrity_check failed: ${String(integrity)}`);
    }
    const foreignKeys = db.pragma('foreign_key_check');
    if (foreignKeys.length > 0) {
      throw new Error(`SQLite foreign_key_check found ${foreignKeys.length} violation(s)`);
    }
  } finally {
    db.close();
  }
}

async function verifyBackup(directory) {
  const manifestPath = path.join(directory, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Backup manifest not found: ${manifestPath}`);
  }
  const manifest = JSON.parse(await fsp.readFile(manifestPath, 'utf8'));
  const databaseFile = path.basename(String(manifest.databaseFile ?? 'school.db'));
  if (databaseFile !== 'school.db') {
    throw new Error('Backup manifest must reference school.db');
  }
  const backupDatabase = path.join(directory, databaseFile);
  if (!fs.existsSync(backupDatabase)) {
    throw new Error(`Backup database not found: ${backupDatabase}`);
  }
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
  return { manifest, backupDatabase, backupUploads: uploads };
}

async function latestBackup() {
  if (!fs.existsSync(backupDir)) throw new Error('No backups directory exists');
  const entries = (await fsp.readdir(backupDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && /^\d{8}-\d{6}$/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .reverse();
  if (entries.length === 0) throw new Error('No backups found');
  return path.join(backupDir, entries[0]);
}

function resolveBackupDirectory(requested) {
  if (!requested) return latestBackup();
  const fromAppRoot = path.resolve(appRoot, requested);
  if (fs.existsSync(path.join(fromAppRoot, 'manifest.json'))) return fromAppRoot;
  const fromRepositoryRoot = path.resolve(repositoryRoot, requested);
  if (fs.existsSync(path.join(fromRepositoryRoot, 'manifest.json'))) return fromRepositoryRoot;
  throw new Error(`Backup manifest not found under ${fromAppRoot} or ${fromRepositoryRoot}`);
}

function assertServerStopped() {
  if (!fs.existsSync(pidFile)) return;
  const pid = Number((fs.readFileSync(pidFile, 'utf8').trim().split(/\s+/)[0] ?? '').trim());
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new Error(
      `Cannot read the managed server PID from ${pidFile}. Run Stop-School-System.bat.`,
    );
  }
  try {
    process.kill(pid, 0);
    throw new Error(
      `The application is still running (PID ${pid}). Run Stop-School-System.bat first.`,
    );
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('The application is still running')) {
      throw error;
    }
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ESRCH') {
      return;
    }
    throw error;
  }
}

function runSafetyBackup() {
  if (!fs.existsSync(databasePath)) return null;
  const result = spawnSync(process.execPath, ['scripts/backup.mjs'], {
    cwd: appRoot,
    env: { ...process.env, BACKUP_DIR: backupDir },
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(`Safety backup failed: ${(result.stderr || result.stdout || '').trim()}`);
  }
  const output = (result.stdout ?? '').trim();
  return output.split(/\r?\n/).find((line) => line.startsWith('Backup created:')) ?? output;
}

function timestamp() {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\..+$/, '').replace('T', '-');
}

async function restore(options) {
  if (options.confirm !== 'RESTORE') {
    throw new Error('Explicit confirmation is required: --confirm RESTORE');
  }
  const backupDirectory = await resolveBackupDirectory(options.backup);
  const { manifest, backupDatabase, backupUploads } = await verifyBackup(backupDirectory);
  assertServerStopped();
  const safetyBackup = runSafetyBackup();
  const stamp = timestamp();
  const stagedDatabase = `${databasePath}.restore-${stamp}`;
  const stagedUploads = `${uploadDir}.restore-${stamp}`;
  const replacedDatabase = `${databasePath}.replaced-${stamp}`;
  const replacedUploads = `${uploadDir}.replaced-${stamp}`;

  await fsp.mkdir(path.dirname(databasePath), { recursive: true });
  await fsp.mkdir(path.dirname(uploadDir), { recursive: true });
  await fsp.copyFile(backupDatabase, stagedDatabase);
  verifyDatabase(stagedDatabase);

  await fsp.rm(stagedUploads, { recursive: true, force: true });
  await fsp.cp(backupUploads, stagedUploads, { recursive: true });
  const stagedStats = await directoryStats(stagedUploads);
  if (stagedStats.files !== manifest.uploadFiles || stagedStats.bytes !== manifest.uploadBytes) {
    throw new Error('Staged upload files do not match the backup manifest');
  }

  let databaseSwapped = false;
  let uploadsSwapped = false;
  try {
    for (const suffix of ['-wal', '-shm']) {
      await fsp.rm(`${databasePath}${suffix}`, { force: true });
    }
    if (fs.existsSync(databasePath)) await fsp.rename(databasePath, replacedDatabase);
    await fsp.rename(stagedDatabase, databasePath);
    databaseSwapped = true;

    if (fs.existsSync(uploadDir)) await fsp.rename(uploadDir, replacedUploads);
    await fsp.rename(stagedUploads, uploadDir);
    uploadsSwapped = true;

    verifyDatabase(databasePath);
  } catch (error) {
    if (uploadsSwapped) {
      await fsp.rm(uploadDir, { recursive: true, force: true });
      if (fs.existsSync(replacedUploads)) await fsp.rename(replacedUploads, uploadDir);
    }
    if (databaseSwapped) {
      await fsp.rm(databasePath, { force: true });
      if (fs.existsSync(replacedDatabase)) await fsp.rename(replacedDatabase, databasePath);
    }
    throw error;
  }

  console.log(`Restore completed: ${databasePath}`);
  console.log(`Uploads restored: ${uploadDir}`);
  console.log(`Backup source: ${backupDirectory}`);
  console.log(`Safety backup: ${safetyBackup || 'not required (no existing database)'}`);
  console.log(`Replaced database: ${replacedDatabase}`);
  console.log(`Replaced uploads: ${replacedUploads}`);
}

const options = parseArgs(process.argv.slice(2));
restore(options).catch((error) => {
  fail(error instanceof Error ? error.message : 'unknown error');
});
