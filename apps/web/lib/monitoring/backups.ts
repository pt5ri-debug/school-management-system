import 'server-only';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import Database from 'better-sqlite3';
import { resolveBackupDir } from '../paths';
import type { AuthContext } from '../security/session';
import { MONITORING_AUDIT_ACTIONS, MONITORING_PERMISSIONS } from './constants';
import type { ComponentStatus } from './constants';
import {
  auditMonitoring,
  recordCheckRun,
  requireAllBranches,
  requireMonitoringPermission,
  safeErrorMessage,
} from './shared';

const BACKUP_NAME = /^\d{8}-\d{6}(?:-\d+)?$/;

interface BackupManifest {
  formatVersion?: number;
  createdAt?: string;
  databaseFile?: string;
  databaseBytes?: number;
  databaseSha256?: string;
  uploadFiles?: number;
  uploadBytes?: number;
  retentionDays?: number;
}

interface BackupStatusFile {
  lastStartedAt?: string;
  lastCompletedAt?: string;
  lastFailedAt?: string;
  lastFailureMessage?: string;
  lastVerifiedAt?: string;
  lastVerificationStatus?: string;
  lastVerificationMessage?: string;
  durationMs?: number;
}

export interface BackupHealth {
  status: ComponentStatus;
  destinationAvailable: boolean;
  latestBackupId: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastFailureMessage: string | null;
  lastVerifiedAt: string | null;
  verificationStatus: string | null;
  verificationMessage: string | null;
  backupAgeHours: number | null;
  overdue: boolean;
  durationMs: number | null;
  databaseBytes: number | null;
  uploadFiles: number | null;
  uploadBytes: number | null;
  databaseIncluded: boolean;
  documentsIncluded: boolean;
  retentionDays: number | null;
  reason: string | null;
  checkedAt: string;
}

function backupDirectories(): string[] {
  const directory = resolveBackupDir();
  if (!fs.existsSync(directory)) return [];
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && BACKUP_NAME.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .reverse();
}

async function readJson<T>(filePath: string): Promise<T | null> {
  try {
    return JSON.parse(await fsp.readFile(filePath, 'utf8')) as T;
  } catch {
    return null;
  }
}

async function sha256File(filePath: string): Promise<string> {
  const hash = crypto.createHash('sha256');
  const stream = fs.createReadStream(filePath);
  for await (const chunk of stream) hash.update(chunk);
  return hash.digest('hex');
}

async function directoryStats(directory: string): Promise<{ files: number; bytes: number }> {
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

function verifyDatabaseFile(filePath: string): void {
  const db = new Database(filePath, { readonly: true, fileMustExist: true });
  try {
    const result = String(db.pragma('integrity_check', { simple: true }));
    if (result !== 'ok') throw new Error(`SQLite integrity_check returned ${result}`);
    const violations = db.pragma('foreign_key_check') as unknown[];
    if (violations.length > 0) throw new Error('SQLite foreign_key_check found violations');
  } finally {
    db.close();
  }
}

export async function getBackupHealth(context: AuthContext): Promise<BackupHealth> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.backupView);
  requireAllBranches(context);
  const checkedAt = new Date().toISOString();
  const directory = resolveBackupDir();
  const destinationAvailable = fs.existsSync(directory);
  const ids = backupDirectories();
  const latestBackupId = ids[0] ?? null;
  const statusFile = destinationAvailable
    ? await readJson<BackupStatusFile>(path.join(directory, 'status.json'))
    : null;
  const manifest = latestBackupId
    ? await readJson<BackupManifest>(path.join(directory, latestBackupId, 'manifest.json'))
    : null;
  const lastSuccessAt = manifest?.createdAt ?? statusFile?.lastCompletedAt ?? null;
  const ageHours = lastSuccessAt
    ? Math.max(0, (Date.now() - new Date(lastSuccessAt).getTime()) / 3_600_000)
    : null;
  const overdue = ageHours !== null && ageHours > 36;
  const status: ComponentStatus = !destinationAvailable
    ? 'CRITICAL'
    : !latestBackupId
      ? 'WARNING'
      : statusFile?.lastFailedAt &&
          (!lastSuccessAt || new Date(statusFile.lastFailedAt) > new Date(lastSuccessAt))
        ? 'WARNING'
        : overdue
          ? ageHours !== null && ageHours > 72
            ? 'CRITICAL'
            : 'WARNING'
          : 'HEALTHY';
  return {
    status,
    destinationAvailable,
    latestBackupId,
    lastSuccessAt,
    lastFailureAt: statusFile?.lastFailedAt ?? null,
    lastFailureMessage: statusFile?.lastFailureMessage ?? null,
    lastVerifiedAt: statusFile?.lastVerifiedAt ?? null,
    verificationStatus: statusFile?.lastVerificationStatus ?? (manifest ? 'VERIFIED' : null),
    verificationMessage: statusFile?.lastVerificationMessage ?? null,
    backupAgeHours: ageHours === null ? null : Number(ageHours.toFixed(2)),
    overdue,
    durationMs: statusFile?.durationMs ?? null,
    databaseBytes: manifest?.databaseBytes ?? null,
    uploadFiles: manifest?.uploadFiles ?? null,
    uploadBytes: manifest?.uploadBytes ?? null,
    databaseIncluded: Boolean(manifest?.databaseFile && manifest?.databaseBytes),
    documentsIncluded: manifest?.uploadFiles !== undefined,
    retentionDays: manifest?.retentionDays ?? null,
    reason: destinationAvailable ? null : 'Backup destination is not accessible',
    checkedAt,
  };
}

export async function verifyLatestBackup(context: AuthContext) {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.backupVerify);
  requireAllBranches(context);
  const directory = resolveBackupDir();
  const latestBackupId = backupDirectories()[0];
  if (!latestBackupId) throw new Error('No backup is available for verification');
  const backupPath = path.join(directory, latestBackupId);
  const manifest = await readJson<BackupManifest>(path.join(backupPath, 'manifest.json'));
  if (!manifest) throw new Error('Backup manifest is missing or invalid');
  let status: ComponentStatus = 'HEALTHY';
  let message = 'Backup verified';
  try {
    const databasePath = path.join(backupPath, manifest.databaseFile ?? 'school.db');
    verifyDatabaseFile(databasePath);
    const actualHash = await sha256File(databasePath);
    if (!manifest.databaseSha256 || actualHash !== manifest.databaseSha256) {
      throw new Error('Backup database hash does not match the manifest');
    }
    const uploads = await directoryStats(path.join(backupPath, 'uploads'));
    if (uploads.files !== manifest.uploadFiles || uploads.bytes !== manifest.uploadBytes) {
      throw new Error('Backup document counts do not match the manifest');
    }
  } catch (error) {
    status = 'CRITICAL';
    message = safeErrorMessage(error);
  }
  const verifiedAt = new Date().toISOString();
  const statusFile = path.join(directory, 'status.json');
  const previous = await readJson<BackupStatusFile>(statusFile);
  await fsp
    .writeFile(
      statusFile,
      `${JSON.stringify(
        {
          ...(previous ?? {}),
          lastVerifiedAt: verifiedAt,
          lastVerificationStatus: status,
          lastVerificationMessage: message,
        },
        null,
        2,
      )}\n`,
    )
    .catch(() => undefined);
  await recordCheckRun({
    context,
    checkType: 'BACKUP',
    status,
    summaryEn: status === 'HEALTHY' ? 'Backup verification passed' : 'Backup verification failed',
    summaryAr:
      status === 'HEALTHY' ? 'نجح التحقق من النسخة الاحتياطية' : 'فشل التحقق من النسخة الاحتياطية',
    details: { backupId: latestBackupId, status, message, verifiedAt },
  });
  await auditMonitoring(
    context,
    MONITORING_AUDIT_ACTIONS.backupVerified,
    'backup',
    latestBackupId,
    { status, message },
    null,
    status === 'HEALTHY' ? 'INFO' : 'CRITICAL',
  );
  return { backupId: latestBackupId, status, message, verifiedAt };
}
