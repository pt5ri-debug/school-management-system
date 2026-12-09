import 'server-only';
import fs from 'node:fs/promises';
import { prisma } from '../db';
import { resolveUploadDir } from '../paths';
import { hashUpload, listUploadFiles, uploadExists } from '../storage';
import type { AuthContext } from '../security/session';
import { MONITORING_AUDIT_ACTIONS, MONITORING_PERMISSIONS } from './constants';
import type { ComponentStatus } from './constants';
import {
  auditMonitoring,
  latestCheck,
  parseSafeJson,
  recordCheckRun,
  requireAllBranches,
  requireMonitoringPermission,
  safeErrorMessage,
} from './shared';

export interface StorageHealth {
  status: ComponentStatus;
  available: boolean;
  documentCount: number;
  totalDocumentBytes: number;
  diskTotalBytes: number | null;
  diskFreeBytes: number | null;
  diskFreePercent: number | null;
  lastIntegrityCheck: {
    status: string;
    createdAt: string;
    summaryEn: string;
    details: unknown;
  } | null;
  reason: string | null;
  checkedAt: string;
}

async function diskStats(directory: string) {
  try {
    const stats = await fs.statfs(directory);
    const total = Number(stats.blocks) * Number(stats.bsize);
    const free = Number(stats.bavail) * Number(stats.bsize);
    return { total, free, freePercent: total > 0 ? (free / total) * 100 : null };
  } catch {
    return { total: null, free: null, freePercent: null };
  }
}

export async function getStorageHealth(context: AuthContext): Promise<StorageHealth> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.storageView);
  requireAllBranches(context);
  const checkedAt = new Date().toISOString();
  const directory = resolveUploadDir();
  let available = false;
  let reason: string | null = null;
  try {
    await fs.access(directory);
    available = true;
  } catch (error) {
    reason = safeErrorMessage(error);
  }
  const [documentCount, aggregate, disk, last] = await Promise.all([
    prisma.attachment.count({ where: { organizationId: context.user.organizationId } }),
    prisma.attachment.aggregate({
      where: { organizationId: context.user.organizationId },
      _sum: { sizeBytes: true },
    }),
    diskStats(available ? directory : resolveUploadDir()),
    latestCheck(context, 'STORAGE'),
  ]);
  return {
    status: available ? 'HEALTHY' : 'CRITICAL',
    available,
    documentCount,
    totalDocumentBytes: aggregate._sum.sizeBytes ?? 0,
    diskTotalBytes: disk.total,
    diskFreeBytes: disk.free,
    diskFreePercent: disk.freePercent === null ? null : Number(disk.freePercent.toFixed(2)),
    lastIntegrityCheck: last
      ? {
          status: last.status,
          createdAt: last.createdAt.toISOString(),
          summaryEn: last.summaryEn,
          details: parseSafeJson(last.detailsJson),
        }
      : null,
    reason,
    checkedAt,
  };
}

export interface StorageIntegrityResult {
  status: ComponentStatus;
  scannedFiles: number;
  truncated: boolean;
  missingCount: number;
  hashMismatchCount: number;
  orphanCount: number;
  missingAttachmentIds: string[];
  mismatchedAttachmentIds: string[];
  checkedAt: string;
}

export async function runStorageIntegrityCheck(
  context: AuthContext,
): Promise<StorageIntegrityResult> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.storageCheck);
  requireAllBranches(context);
  const directory = resolveUploadDir();
  try {
    await fs.access(directory);
  } catch {
    throw new Error('Document storage is not accessible');
  }
  const maxFiles = 5000;
  const total = await prisma.attachment.count({
    where: { organizationId: context.user.organizationId },
  });
  const rows = await prisma.attachment.findMany({
    where: { organizationId: context.user.organizationId },
    select: { id: true, storagePath: true, sha256: true },
    orderBy: { createdAt: 'asc' },
    take: maxFiles,
  });
  const missingAttachmentIds: string[] = [];
  const mismatchedAttachmentIds: string[] = [];
  for (const row of rows) {
    if (!(await uploadExists(row.storagePath))) {
      missingAttachmentIds.push(row.id);
      continue;
    }
    try {
      const actual = await hashUpload(row.storagePath);
      if (actual !== row.sha256) mismatchedAttachmentIds.push(row.id);
    } catch {
      missingAttachmentIds.push(row.id);
    }
  }
  const files = await listUploadFiles();
  const known = new Set(rows.map((row) => row.storagePath));
  const orphanCount = files.filter((file) => !known.has(file.storagePath)).length;
  const status: ComponentStatus =
    missingAttachmentIds.length > 0 || mismatchedAttachmentIds.length > 0
      ? 'CRITICAL'
      : orphanCount > 0
        ? 'WARNING'
        : 'HEALTHY';
  const result: StorageIntegrityResult = {
    status,
    scannedFiles: rows.length,
    truncated: total > rows.length,
    missingCount: missingAttachmentIds.length,
    hashMismatchCount: mismatchedAttachmentIds.length,
    orphanCount,
    missingAttachmentIds: missingAttachmentIds.slice(0, 20),
    mismatchedAttachmentIds: mismatchedAttachmentIds.slice(0, 20),
    checkedAt: new Date().toISOString(),
  };
  await recordCheckRun({
    context,
    checkType: 'STORAGE',
    status,
    summaryEn:
      status === 'HEALTHY'
        ? 'Document storage integrity check passed'
        : 'Document storage integrity check found issues',
    summaryAr:
      status === 'HEALTHY'
        ? 'نجح فحص سلامة تخزين المستندات'
        : 'وجد فحص سلامة تخزين المستندات مشكلات',
    details: result as unknown as Record<string, unknown>,
  });
  await auditMonitoring(
    context,
    MONITORING_AUDIT_ACTIONS.storageCheckRun,
    'storage',
    null,
    result as unknown as Record<string, unknown>,
    null,
    status === 'HEALTHY' ? 'INFO' : status === 'WARNING' ? 'WARN' : 'CRITICAL',
  );
  return result;
}
