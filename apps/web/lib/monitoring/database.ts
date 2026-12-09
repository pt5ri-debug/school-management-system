import 'server-only';
import fs from 'node:fs/promises';
import Database from 'better-sqlite3';
import { prisma } from '../db';
import { pingDatabase } from '../db';
import { resolveDatabasePath } from '../paths';
import type { AuthContext } from '../security/session';
import { MONITORING_AUDIT_ACTIONS, MONITORING_PERMISSIONS } from './constants';
import {
  auditMonitoring,
  latestCheck,
  monitoringError,
  parseSafeJson,
  recordCheckRun,
  requireAllBranches,
  requireMonitoringPermission,
  safeErrorMessage,
  worstStatus,
} from './shared';
import type { ComponentStatus } from './constants';

export interface DatabaseHealth {
  status: ComponentStatus;
  engine: 'SQLite';
  connected: boolean;
  version: string | null;
  journalMode: string | null;
  synchronous: string | null;
  busyTimeoutMs: number | null;
  databaseBytes: number | null;
  walBytes: number | null;
  shmBytes: number | null;
  pageCount: number | null;
  pageSize: number | null;
  freePages: number | null;
  schemaVersion: string | null;
  appliedMigrations: number | null;
  lastIntegrityCheck: {
    status: string;
    createdAt: string;
    summaryEn: string;
    details: unknown;
  } | null;
  reason: string | null;
  checkedAt: string;
}

async function fileSize(filePath: string): Promise<number | null> {
  try {
    return (await fs.stat(filePath)).size;
  } catch {
    return null;
  }
}

export async function getDatabaseHealth(context: AuthContext): Promise<DatabaseHealth> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.databaseView);
  requireAllBranches(context);
  const checkedAt = new Date().toISOString();
  try {
    await pingDatabase();
    const [versionRows, journalRows, syncRows, busyRows, pageRows, sizeRows, freeRows] =
      await Promise.all([
        prisma.$queryRaw<Array<{ version: string }>>`SELECT sqlite_version() AS version`,
        prisma.$queryRawUnsafe<Array<{ journal_mode: string }>>('PRAGMA journal_mode'),
        prisma.$queryRawUnsafe<Array<{ synchronous: number }>>('PRAGMA synchronous'),
        prisma.$queryRawUnsafe<Array<{ timeout: number }>>('PRAGMA busy_timeout'),
        prisma.$queryRawUnsafe<Array<{ page_count: number }>>('PRAGMA page_count'),
        prisma.$queryRawUnsafe<Array<{ page_size: number }>>('PRAGMA page_size'),
        prisma.$queryRawUnsafe<Array<{ freelist_count: number }>>('PRAGMA freelist_count'),
      ]);
    const databasePath = resolveDatabasePath();
    const [databaseBytes, walBytes, shmBytes] = await Promise.all([
      databasePath === ':memory:' ? null : fileSize(databasePath),
      databasePath === ':memory:' ? null : fileSize(`${databasePath}-wal`),
      databasePath === ':memory:' ? null : fileSize(`${databasePath}-shm`),
    ]);
    let schemaVersion: string | null = null;
    let appliedMigrations: number | null = null;
    try {
      const migrations = await prisma.$queryRaw<Array<{ migration_name: string }>>`
        SELECT migration_name FROM _prisma_migrations
        WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
        ORDER BY finished_at DESC
      `;
      schemaVersion = migrations[0]?.migration_name ?? null;
      appliedMigrations = migrations.length;
    } catch {
      schemaVersion = null;
    }
    const last = await latestCheck(context, 'DATABASE');
    return {
      status: 'HEALTHY',
      engine: 'SQLite',
      connected: true,
      version: versionRows[0]?.version ?? null,
      journalMode: journalRows[0]?.journal_mode ?? null,
      synchronous:
        Number(syncRows[0]?.synchronous) === 0
          ? 'OFF'
          : Number(syncRows[0]?.synchronous) === 1
            ? 'NORMAL'
            : Number(syncRows[0]?.synchronous) === 2
              ? 'FULL'
              : null,
      busyTimeoutMs:
        busyRows[0]?.timeout === undefined || busyRows[0]?.timeout === null
          ? null
          : Number(busyRows[0].timeout),
      databaseBytes,
      walBytes,
      shmBytes,
      pageCount:
        pageRows[0]?.page_count === undefined || pageRows[0]?.page_count === null
          ? null
          : Number(pageRows[0].page_count),
      pageSize:
        sizeRows[0]?.page_size === undefined || sizeRows[0]?.page_size === null
          ? null
          : Number(sizeRows[0].page_size),
      freePages:
        freeRows[0]?.freelist_count === undefined || freeRows[0]?.freelist_count === null
          ? null
          : Number(freeRows[0].freelist_count),
      schemaVersion,
      appliedMigrations,
      lastIntegrityCheck: last
        ? {
            status: last.status,
            createdAt: last.createdAt.toISOString(),
            summaryEn: last.summaryEn,
            details: parseSafeJson(last.detailsJson),
          }
        : null,
      reason: null,
      checkedAt,
    };
  } catch (error) {
    return {
      status: 'CRITICAL',
      engine: 'SQLite',
      connected: false,
      version: null,
      journalMode: null,
      synchronous: null,
      busyTimeoutMs: null,
      databaseBytes: null,
      walBytes: null,
      shmBytes: null,
      pageCount: null,
      pageSize: null,
      freePages: null,
      schemaVersion: null,
      appliedMigrations: null,
      lastIntegrityCheck: null,
      reason: safeErrorMessage(error),
      checkedAt,
    };
  }
}

export async function runDatabaseIntegrityCheck(context: AuthContext) {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.databaseCheck);
  requireAllBranches(context);
  const databasePath = resolveDatabasePath();
  if (databasePath === ':memory:') {
    throw monitoringError(400, 'unsupported', 'Database integrity check requires a file database');
  }
  let quickCheck: string;
  let foreignKeyViolations: number;
  let integrityCheck: string;
  try {
    const db = new Database(databasePath, { readonly: true, fileMustExist: true });
    try {
      quickCheck = String(db.pragma('quick_check', { simple: true }));
      integrityCheck = String(db.pragma('integrity_check', { simple: true }));
      foreignKeyViolations = (db.pragma('foreign_key_check') as unknown[]).length;
    } finally {
      db.close();
    }
  } catch (error) {
    const message = safeErrorMessage(error);
    await recordCheckRun({
      context,
      checkType: 'DATABASE',
      status: 'CRITICAL',
      summaryEn: 'Database integrity check could not complete',
      summaryAr: 'تعذر إكمال فحص سلامة قاعدة البيانات',
      details: { error: message },
    });
    throw monitoringError(
      500,
      'database_check_failed',
      'Database integrity check could not complete',
    );
  }
  const status: ComponentStatus =
    quickCheck === 'ok' && integrityCheck === 'ok' && foreignKeyViolations === 0
      ? 'HEALTHY'
      : 'CRITICAL';
  const details = {
    quickCheck,
    integrityCheck,
    foreignKeyViolations,
    checkedAt: new Date().toISOString(),
  };
  await recordCheckRun({
    context,
    checkType: 'DATABASE',
    status,
    summaryEn:
      status === 'HEALTHY'
        ? 'Database integrity check passed'
        : 'Database integrity check found issues',
    summaryAr:
      status === 'HEALTHY' ? 'نجح فحص سلامة قاعدة البيانات' : 'وجد فحص سلامة قاعدة البيانات مشكلات',
    details,
  });
  await auditMonitoring(
    context,
    MONITORING_AUDIT_ACTIONS.databaseCheckRun,
    'database',
    null,
    details,
    null,
    status === 'HEALTHY' ? 'INFO' : 'CRITICAL',
  );
  return { status, ...details };
}

export function databaseStatusFromHealth(health: DatabaseHealth): ComponentStatus {
  return health.status;
}

export function databaseOverall(statuses: ComponentStatus[]): ComponentStatus {
  return worstStatus(statuses);
}
